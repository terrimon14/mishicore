"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent } from "react";
import { projectTypeIds } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import {
  contactSchema, countWords, fieldErrors, LIMITS, validateField,
  type ContactField, type ContactResponse, type FieldErrors,
} from "@/lib/contact/schema";
import Icon from "./Icon";

export type FormCopy = Dictionary["Contact"]["form"];
type Values = Record<ContactField, string>;
type Status =
  | { kind: "idle" | "sending" }
  | { kind: "error"; message: string }
  | { kind: "success"; email: string };

const subscribe = () => () => {};
const browserSnapshot = () => true;
const serverSnapshot = () => false;
const empty: Values = { name: "", email: "", company: "", type: "", message: "" };
const maxLength: Partial<Record<ContactField, number>> = {
  name: LIMITS.name.max, email: LIMITS.email.max, company: LIMITS.company.max,
  // Room past the limit, so pasted text is not cut silently: the counter and the error say what to trim.
  message: LIMITS.message.maxChars + 500,
};
const autoComplete: Partial<Record<ContactField, string>> = { name: "name", email: "email", company: "organization" };

/**
 * Contact form. Validates as the visitor goes (the same rules as the server), shows a live word and
 * character count, and posts to /api/contact. The typed data stays put after any failure and is
 * cleared only once the server confirms the email was sent.
 */
export default function ContactForm({ copy }: { copy: FormCopy }) {
  const hydrated = useSyncExternalStore(subscribe, browserSnapshot, serverSnapshot);
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [trap, setTrap] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef(0);
  const inFlight = useRef(false);

  useEffect(() => { if (hydrated && !startedAt.current) startedAt.current = Date.now(); }, [hydrated]);
  useEffect(() => { if (status.kind === "success") successRef.current?.focus(); }, [status.kind]);

  const sending = status.kind === "sending";
  const words = countWords(values.message);
  const chars = values.message.trim().length;
  const overWords = words > LIMITS.message.maxWords;
  const overChars = chars > LIMITS.message.maxChars;

  const errorText = (field: ContactField, code?: string) => {
    if (!code) return "";
    const messages = copy.errors[field] as Record<string, string>;
    return messages[code] ?? Object.values(messages)[0];
  };

  function change(event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) {
    const field = event.target.name as ContactField;
    const value = event.target.value;
    setValues(current => ({ ...current, [field]: value }));
    // Once a field shows an error, it is re-checked on every keystroke so the message clears as soon as it is fixed.
    // A message over its limits says so at once, since the send button locks at the same moment.
    const overLimit = field === "message" && (countWords(value) > LIMITS.message.maxWords || value.trim().length > LIMITS.message.maxChars);
    if (errors[field] || overLimit) setErrors(current => ({ ...current, [field]: validateField(field, value) }));
    if (status.kind === "error") setStatus({ kind: "idle" });
  }

  function blur(field: ContactField) {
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
    if (inFlight.current) return; // A second click or Enter while the first request is still running.

    const result = contactSchema.safeParse(values);
    if (!result.success) {
      const found = fieldErrors(result.error);
      setErrors(found);
      setStatus({ kind: "error", message: copy.status.fix });
      focusFirst(found);
      return;
    }

    inFlight.current = true;
    setErrors({});
    setStatus({ kind: "sending" });
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...result.data, website: trap, locale: document.documentElement.lang,
          elapsed: Date.now() - (startedAt.current || Date.now()),
        }),
      });
      const reply = (await response.json().catch(() => null)) as ContactResponse | null;
      if (reply?.ok) {
        setValues(empty);
        setStatus({ kind: "success", email: result.data.email });
        return;
      }
      if (reply?.error === "validation") {
        setErrors(reply.fields);
        setStatus({ kind: "error", message: copy.status.fix });
        focusFirst(reply.fields);
        return;
      }
      const known = reply && reply.error in copy.status ? reply.error as keyof FormCopy["status"] : "server";
      setStatus({ kind: "error", message: copy.status[known] });
    } catch {
      setStatus({ kind: "error", message: copy.status.network });
    } finally {
      inFlight.current = false;
    }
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
        <button type="button" className="button secondary" onClick={() => { startedAt.current = Date.now(); setStatus({ kind: "idle" }); }}>
          <span>{copy.status.again}</span>
        </button>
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
            name, id, value: values[name], onChange: change, onBlur: () => blur(name),
            required: name !== "company", "aria-invalid": Boolean(errors[name]), "aria-describedby": describedBy,
          };
          return <div className={name === "message" ? "field field-wide" : "field"} key={name}>
            <label htmlFor={id}>{label}</label>
            {name === "message" ? <textarea {...props} rows={5} maxLength={maxLength.message} /> :
              name === "type" ? <select {...props}><option value="">{copy.select}</option>{projectTypeIds.map(type => <option key={type} value={type}>{copy.types[type]}</option>)}</select> :
              <input {...props} type={name === "email" ? "email" : "text"} inputMode={name === "email" ? "email" : undefined}
                autoComplete={autoComplete[name]} maxLength={maxLength[name]} spellCheck={name === "email" ? false : undefined} />}
            <div className="field-foot">
              <p className="field-error" id={`error-${name}`} aria-live="polite">{errorText(name, errors[name])}</p>
              {name === "message" && <p className="field-counter" id={`counter-${name}`} aria-label={copy.counter.label}>
                <span data-over={overWords || undefined}>{words}/{LIMITS.message.maxWords} {copy.counter.words}</span>
                <span aria-hidden="true">·</span>
                <span data-over={overChars || undefined}>{chars}/{LIMITS.message.maxChars} {copy.counter.chars}</span>
              </p>}
            </div>
          </div>;
        })}
        {/* Honeypot: hidden from people and assistive technology; bots that fill every input reveal themselves. */}
        <div className="field-trap" aria-hidden="true">
          <label htmlFor="field-website">{copy.trap}</label>
          <input id="field-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={trap} onChange={event => setTrap(event.target.value)} />
        </div>
        <button className="button primary" data-magnetic type="submit" data-sending={sending || undefined} disabled={overWords || overChars}>
          {sending ? <><span className="spinner" aria-hidden="true" /><span>{copy.sending}</span></> : <><span>{copy.send}</span><Icon name="arrow-up-right" /></>}
        </button>
      </fieldset>
      <p role="status" className="form-status" data-kind={status.kind}>{status.kind === "error" ? status.message : sending ? copy.sending : ""}</p>
    </form>
  );
}
