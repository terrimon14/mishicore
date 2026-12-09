"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type CompositionEvent, type FormEvent } from "react";
import { projectTypeIds } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import {
  contactSchema, fieldErrors, LIMITS, measureMessage, overLimit, validateField,
  type ContactError, type ContactField, type ContactResponse, type FieldErrors,
} from "@/lib/contact/schema";
import { filterInput } from "@/lib/contact/input";
import { turnstileSiteKey } from "@/lib/contact/turnstile-keys";
import Icon from "./Icon";
import TurnstileWidget from "./TurnstileWidget";

export type FormCopy = Dictionary["Contact"]["form"];
type Values = Record<ContactField, string>;
type Status =
  | { kind: "idle" | "sending" }
  | { kind: "error"; message: string; alternative?: boolean }
  | { kind: "success"; email: string };

/** The server answers within ~26 s (Turnstile 6 s + SMTP deadline 20 s); past this the browser stops waiting. */
const REQUEST_TIMEOUT_MS = 35_000;
/** Answers after which the Turnstile token is still unused: every other answer gets a fresh token. */
const keepsToken = new Set<string>(["validation", "unavailable"]);
/** Answers that mean the form cannot send right now: the WhatsApp / email alternative is offered with them. */
const offersAlternative = new Set<string>(["unavailable", "captcha_unavailable", "server", "timeout", "pending", "busy", "network", "rejected"]);

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;
const pageLocale = () => (document.documentElement.lang === "en" ? "en" : "es");
const defaultLocale = () => "es";
const empty: Values = { name: "", email: "", company: "", type: "", message: "" };
const autoComplete: Partial<Record<ContactField, string>> = { name: "name", email: "email", company: "organization" };
type TextControl = HTMLInputElement | HTMLTextAreaElement;
/** Error codes that further typing cannot fix, shown while the visitor is still in the field. ("chars" is not one:
 * disallowed characters never reach the value, so it only means an unfinished shape such as "Ana-" mid-"Ana-María".) */
const IMMEDIATE = new Set(["html", "repeated"]);

/**
 * Contact form. Validates as the visitor goes (the same rules and counts as the server), never
 * truncates what is typed or pasted (a value over its limit is flagged instead), shows a live word
 * and character count, asks Turnstile for a token and posts to /api/contact. The typed data stays
 * put after any failure and is cleared only once the server confirms the SMTP server accepted it.
 */
export default function ContactForm({ copy, whatsappUrl, email }: {
  copy: FormCopy;
  /** wa.me link with the predefined message, or null while no number is configured. */
  whatsappUrl: string | null;
  /** Business mailbox, or null. */
  email: string | null;
}) {
  const hydrated = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const siteKey = turnstileSiteKey();
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  /** "Characters removed / edit refused" notices, shown under the field until the visitor leaves it. */
  const [notices, setNotices] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>(
    siteKey ? { kind: "idle" } : { kind: "error", message: copy.status.unavailable, alternative: true });
  const [trap, setTrap] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const locale = useSyncExternalStore(subscribe, pageLocale, defaultLocale);
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const captchaRef = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  /** Cursor to restore once React has written a filtered value back to its field. */
  const pendingCaret = useRef<{ target: TextControl; caret: number } | null>(null);
  // Runs in the same commit as the value change, before the next keystroke can arrive.
  useLayoutEffect(() => {
    const pending = pendingCaret.current;
    if (!pending) return;
    pendingCaret.current = null;
    if (document.activeElement === pending.target) pending.target.setSelectionRange(pending.caret, pending.caret);
  });

  useEffect(() => { if (status.kind === "success") successRef.current?.focus(); }, [status.kind]);
  const pendingCaptcha = copy.status.captchaPending;
  const onToken = useCallback((value: string | null) => {
    setToken(value);
    if (value) setStatus(current => current.kind === "error" && current.message === pendingCaptcha ? { kind: "idle" } : current);
  }, [pendingCaptcha]);

  const sending = status.kind === "sending";
  const { words, chars } = measureMessage(values.message);
  const overWords = words > LIMITS.message.maxWords;
  const overChars = chars > LIMITS.message.maxChars;
  /** Sending is locked while any field shows an error. */
  const hasErrors = Object.values(errors).some(Boolean);

  const errorText = (field: ContactField, code?: string) => {
    if (!code) return "";
    const messages = copy.errors[field] as Record<string, string>;
    return messages[code] ?? Object.values(messages)[0];
  };

  /**
   * Every edit (typing, pasting, mobile keyboards, autofill) passes through the field's allowed
   * characters before it is kept. Name, company and message drop what is not allowed; email refuses
   * the whole edit instead of rewriting an address. Either way a notice says so, and the cursor
   * stays where the visitor was typing. While an IME composes (accents, CJK…) nothing is filtered;
   * the composed text is checked when composition ends.
   */
  function apply(target: TextControl, raw: string) {
    const field = target.name as ContactField;
    const { value, blocked, caret } = filterInput(field, raw, values[field], target.selectionStart ?? raw.length);
    setValues(current => ({ ...current, [field]: value }));
    // The notice stays until the visitor leaves the field, so fast typing does not hide it at once.
    if (blocked && !notices[field]) setNotices(current => ({ ...current, [field]: "blocked" }));
    if (caret !== null) pendingCaret.current = { target, caret };
    // Errors that more typing cannot fix show at once (markup, repetition, over the
    // limit, a second @); the rest wait for the field to lose focus. A field already showing an
    // error is re-checked on every edit, so the message clears as soon as it is fixed.
    const code = validateField(field, value);
    const definite = (code && IMMEDIATE.has(code)) || overLimit(field, value) || (field === "email" && value.split("@").length > 2);
    if (errors[field] || definite) setErrors(current => ({ ...current, [field]: code }));
    if (status.kind === "error" && siteKey) setStatus({ kind: "idle" });
  }

  function change(event: ChangeEvent<TextControl | HTMLSelectElement>) {
    const target = event.target;
    if (target instanceof HTMLSelectElement) {
      setValues(current => ({ ...current, [target.name]: target.value }));
      if (errors[target.name as ContactField]) setErrors(current => ({ ...current, [target.name]: validateField(target.name as ContactField, target.value) }));
      return;
    }
    const field = target.name as ContactField;
    // Mid-composition: keep the raw text so the IME is not interrupted; checked on compositionend.
    if ((event.nativeEvent as InputEvent).isComposing) { setValues(current => ({ ...current, [field]: target.value })); return; }
    apply(target, target.value);
  }

  function compositionEnd(event: CompositionEvent<HTMLElement>) {
    const target = event.currentTarget;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) apply(target, target.value);
  }

  function blur(field: ContactField) {
    if (notices[field]) setNotices(current => ({ ...current, [field]: undefined }));
    // Empty optional or untouched fields stay quiet until the visitor submits.
    if (!values[field] && !errors[field]) return;
    setErrors(current => ({ ...current, [field]: validateField(field, values[field]) }));
  }

  function focusFirst(found: FieldErrors) {
    const first = (Object.keys(empty) as ContactField[]).find(field => found[field]);
    if (first) (formRef.current?.elements.namedItem(first) as HTMLElement | null)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !siteKey) return; // A second click or Enter while the first request is still running.

    const result = contactSchema.safeParse(values);
    if (!result.success) {
      const found = fieldErrors(result.error);
      setErrors(found);
      setStatus({ kind: "error", message: copy.status.fix });
      focusFirst(found);
      return;
    }
    if (!token) {
      setStatus({ kind: "error", message: pendingCaptcha });
      captchaRef.current?.scrollIntoView({ block: "nearest" });
      return;
    }

    inFlight.current = true;
    setErrors({});
    setStatus({ kind: "sending" });
    let error: ContactError | "network" | "validation" | null = null;
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...result.data, website: trap, locale, turnstileToken: token }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const reply = (await response.json().catch(() => null)) as ContactResponse | null;
      if (reply?.ok) {
        setValues(empty);
        setToken(null);
        setStatus({ kind: "success", email: result.data.email });
        return;
      }
      if (reply?.error === "validation") {
        error = "validation";
        setErrors(reply.fields);
        setStatus({ kind: "error", message: copy.status.fix });
        focusFirst(reply.fields);
        return;
      }
      error = reply && reply.error in copy.status ? reply.error : "server";
    } catch (failure) {
      // The browser gave up waiting: the server may still finish sending, so this is not "not sent".
      error = (failure as Error)?.name === "TimeoutError" ? "timeout" : "network";
    } finally {
      inFlight.current = false;
      if (error && !keepsToken.has(error)) setCaptchaReset(n => n + 1);
    }
    setStatus({ kind: "error", message: copy.status[error as keyof FormCopy["status"]], alternative: offersAlternative.has(error) });
  }

  if (status.kind === "success") {
    return (
      <div className="contact-form form-success" ref={successRef} tabIndex={-1} role="status">
        <svg className="success-mark" width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
          <circle cx="28" cy="28" r="26" />
          <path d="M17 29.5l7.5 7.5L39.5 21" />
        </svg>
        <h3>{copy.status.successTitle}</h3>
        <p>{copy.status.successBody.replace("{email}", status.email)}</p>
        {/* Same page, same language: the site's smooth anchor scroll (off with reduced motion) takes the visitor to the hero. */}
        <a className="button secondary" href="#inicio"><span>{copy.status.home}</span></a>
      </div>
    );
  }

  return (
    <form ref={formRef} className="contact-form" noValidate onSubmit={submit} aria-busy={sending}>
      <fieldset disabled={!hydrated || sending}>
        {(Object.entries(copy.fields) as [ContactField, string][]).map(([name, label]) => {
          const id = `field-${name}`;
          const describedBy = name === "message" ? `error-${name} counter-${name}` : `error-${name}`;
          const props = {
            name, id, value: values[name], onChange: change, onBlur: () => blur(name), onCompositionEnd: compositionEnd,
            required: name !== "company", "aria-invalid": Boolean(errors[name]), "aria-describedby": describedBy,
          };
          return <div className={name === "message" ? "field field-wide" : "field"} key={name}>
            <label htmlFor={id}>{label}</label>
            {name === "message" ? <textarea {...props} rows={5} /> :
              name === "type" ? <select {...props}><option value="">{copy.select}</option>{projectTypeIds.map(type => <option key={type} value={type}>{copy.types[type]}</option>)}</select> :
              // Email is a text input with the email keyboard: type="email" exposes no cursor position,
              // which the live filter needs to keep the caret where the visitor is typing.
              <input {...props} type="text" inputMode={name === "email" ? "email" : undefined}
                autoComplete={autoComplete[name]} spellCheck={name === "email" ? false : undefined}
                autoCapitalize={name === "email" ? "none" : undefined} autoCorrect={name === "email" ? "off" : undefined} />}
            <div className="field-foot">
              <p className="field-error" id={`error-${name}`} aria-live="polite">{errorText(name, errors[name]) || errorText(name, notices[name])}</p>
              {name === "message" && <p className="field-counter" id={`counter-${name}`} aria-label={copy.counter.label}>
                <span data-over={overWords || undefined}>{words}/{LIMITS.message.maxWords} {copy.counter.words}</span>
                <span aria-hidden="true">·</span>
                <span data-over={overChars || undefined}>{chars}/{LIMITS.message.maxChars} {copy.counter.chars}</span>
              </p>}
            </div>
          </div>;
        })}
        {/* Honeypot: inert (no focus, no autofill, hidden from assistive technology); only scripts that
            fill every input in the HTML reach it. Filled, the server answers with a visible error. */}
        <div className="field-trap" aria-hidden="true" inert>
          <label htmlFor="field-trap">{copy.trap}</label>
          <input id="field-trap" name="contact_trap" type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={event => setTrap(event.target.value)} />
        </div>
        {siteKey && <div className="field field-wide field-captcha" ref={captchaRef}>
          <TurnstileWidget siteKey={siteKey} locale={locale} resetKey={captchaReset} onToken={onToken} copy={copy.captcha} />
        </div>}
        <button className="button primary" data-magnetic type="submit" data-sending={sending || undefined} disabled={!siteKey || overWords || overChars || hasErrors}>
          {sending ? <><span className="spinner" aria-hidden="true" /><span>{copy.sending}</span></> : <><span>{copy.send}</span><Icon name="arrow-up-right" /></>}
        </button>
      </fieldset>
      <div role="status" className="form-status" data-kind={status.kind}>
        {status.kind === "error" ? <p>{status.message}</p> : sending ? <p>{copy.sending}</p> : null}
        {status.kind === "error" && status.alternative && (whatsappUrl || email) && <p className="form-alt">
          {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">{copy.status.altWhatsapp}<span className="sr-only"> {copy.status.newTab}</span></a>}
          {whatsappUrl && email && <span aria-hidden="true">·</span>}
          {email && <a href={`mailto:${email}`}>{email}</a>}
        </p>}
      </div>
    </form>
  );
}
