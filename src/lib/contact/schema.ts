import { z } from "zod";
import { projectTypeIds } from "@/content/site";

/**
 * The contact form's rules, shared by the browser (instant feedback) and the server (the only
 * check that counts). Every error is a short code; the form translates it from
 * messages/<locale>.json (Contact.form.errors.<field>.<code>).
 *
 * These patterns describe what a valid value looks like. They are not the security boundary on
 * their own: the server also caps the request size, escapes every value before it reaches the
 * HTML template and lets Nodemailer encode the headers.
 *
 * Lengths are counted in Unicode characters (code points) of the normalised text, the same way in
 * the browser's counter and on the server, so "é" typed or pasted in either form counts once.
 */

export const LIMITS = {
  name: { min: 2, max: 60 },
  email: { max: 254 },
  company: { max: 80 },
  message: { min: 10, maxChars: 1500, maxWords: 200 },
} as const;

/** Canonical Unicode form (NFC), so a letter typed or pasted in two different ways is one character. */
const nfc = (value: string) => value.normalize("NFC");
/** Characters as a reader counts them: code points, not UTF-16 units. */
export const charCount = (value: string) => Array.from(value).length;
/** Words as a reader counts them: runs of non-space characters. */
export const countWords = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;

/** One-line fields: NFC, trimmed, inner runs of spaces collapsed to one. */
export const prepareLine = (value: string) => nfc(value).trim().replace(/\s+/gu, " ");
/** Message: NFC, Windows/old-Mac line breaks unified to \n, trimmed. */
export const prepareMessage = (value: string) => nfc(value).replace(/\r\n?/gu, "\n").trim();
/** What the counter under the message shows, measured exactly as the server measures it. */
export const measureMessage = (raw: string) => {
  const text = prepareMessage(raw);
  return { chars: charCount(text), words: countWords(text) };
};

/**
 * Invisible or text-direction characters that can disguise what a value says, written as escapes
 * so they stay visible in the source: C0/C1 controls, soft hyphen, Arabic letter mark, Mongolian
 * vowel separator, zero-width characters and joiners, LRM/RLM, bidi embeddings and overrides
 * (U+202A–U+202E), word joiner and invisible operators, bidi isolates (U+2066–U+2069) and the BOM.
 */
const INVISIBLE = "\\u00AD\\u061C\\u180E\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2064\\u2066-\\u2069\\uFEFF";
const CONTROL = new RegExp(`[\\u0000-\\u001F\\u007F-\\u009F${INVISIBLE}]`, "u");
/** Same, but line breaks and tabs are allowed (message body). */
const CONTROL_EXCEPT_LINES = new RegExp(`[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F${INVISIBLE}]`, "u");
/**
 * The start of a tag, closing tag, comment or doctype ("<b", "</", "<!--", "<?xml"). A comparison
 * such as "a < b" is not markup (browsers do not read it as a tag either) and is allowed.
 */
const HTML_TAG = /<[/!?]?[a-z]|<!--/iu;

/**
 * Names in any language: letters with their accents and marks, joined by one space, apostrophe
 * (' or ’), hyphen, Catalan middle dot (Gabriel·la) or an initial's full stop ("J. R. Martínez").
 */
const NAME = /^\p{L}[\p{L}\p{M}]*(?:(?:[ '’·-]|\. ?)\p{L}[\p{L}\p{M}]*)*\.?$/u;
/**
 * The characters each field accepts at all, one character at a time (regex class bodies). The form
 * drops anything else as it is typed, pasted or autofilled (the email field refuses the whole
 * change instead), and the server checks the same sets again: one source of truth for both.
 */
const CHARS = {
  /** Letters of any language with their accents, space, apostrophes, hyphen, an initial's full stop, Catalan middle dot. */
  name: String.raw`\p{L}\p{M} '’.·\-`,
  /** Letters, numbers, space and . , - ' & ( ): "MishiCore S.R.L.", "Empresa 360", "García & Asociados". */
  company: String.raw`\p{L}\p{M}\p{N} .,'’&()\-`,
  /** Exactly what the email check (Zod) accepts: ASCII letters and digits, . _ ' + - and @. */
  email: String.raw`A-Za-z0-9._'+@\-`,
  /**
   * Letters, numbers, spaces and line breaks, punctuation (¿? ¡! . , ; : « » " ( ) / % * & # @ …),
   * currency and maths signs (+ = < > ± × ÷ ← →), plus ^ ` ´ ¨ ° © ® ™ № ℃ ✓ ✔.
   * No emoji, pictographs, control codes or invisible characters.
   */
  message: String.raw`\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{Sc}\p{Sm}\n\t^` + "`" + "´¨°©®™№℃✓✔",
} as const;
type FilteredField = keyof typeof CHARS;
const only = (field: FilteredField) => new RegExp(`^[${CHARS[field]}]*$`, "u");
const outside = (field: FilteredField) => new RegExp(`[^${CHARS[field]}]`, "gu");

const COMPANY = only("company");
const MESSAGE = only("message");
const EMAIL_CHARS = only("email");

/**
 * Typed or pasted text with the characters its field does not accept removed; `blocked` says
 * whether anything was removed, so the form can say so. (Email works differently: acceptEmailInput.)
 */
export function keepAllowed(field: "name" | "company" | "message", text: string) {
  const value = text.replace(outside(field), "");
  return { value, blocked: value !== text };
}

/**
 * Email input is never rewritten character by character: removing a character from a pasted
 * address could leave a different, valid address. Whitespace around it is dropped (the address
 * stays the same); anything else not allowed refuses the whole change (null).
 */
export function acceptEmailInput(text: string): string | null {
  const value = text.trim();
  return EMAIL_CHARS.test(value) ? value : null;
}

/**
 * Abuse patterns: one character 6+ times in a row ("!!!!!!", "aaaaaa"; digits are exempt, so
 * 1000000 is fine), a 2–4 letter chunk 6+ times ("jajajajajaja"), one word 5+ times in a row.
 */
const REPEATED = [
  /([^\s\p{N}])\1{5,}/u,
  /(\p{L}{2,4})\1{5,}/iu,
  /(?<![\p{L}\p{M}])(\p{L}[\p{L}\p{M}]*)(?:\s+\1(?![\p{L}\p{M}])){4,}/iu,
];
/** A message must say something in words: at least this many letters (not only numbers, symbols or spaces). */
const MIN_LETTERS = 3;
const letterCount = (value: string) => value.match(/\p{L}/gu)?.length ?? 0;
/** Domain labels of 1–63 characters that neither start nor end with a hyphen. */
const validDomain = (email: string) => {
  const domain = email.split("@")[1];
  return !domain || domain.split(".").every(label => label.length > 0 && label.length <= 63 && !label.startsWith("-") && !label.endsWith("-"));
};

const name = z.string()
  .transform(prepareLine)
  .pipe(z.string()
    .min(1, "required")
    .refine(value => charCount(value) >= LIMITS.name.min && charCount(value) <= LIMITS.name.max, "length")
    .regex(NAME, "chars"));

const email = z.string()
  // A line break anywhere (even at the ends) is header injection, not a typo: reject before trimming.
  .refine(value => !/[\r\n]/u.test(value), "format")
  .transform(value => nfc(value).trim())
  .pipe(z.string()
    .min(1, "required")
    .max(LIMITS.email.max, "length")
    .refine(value => !CONTROL.test(value), "format")
    .pipe(z.email("format"))
    .refine(validDomain, "format"));

const company = z.string()
  .transform(prepareLine)
  .pipe(z.string()
    .refine(value => charCount(value) <= LIMITS.company.max, "length")
    .refine(value => !CONTROL.test(value) && !HTML_TAG.test(value), "chars")
    .regex(COMPANY, "chars")
    // Not only punctuation: a company name has at least one letter or number.
    .refine(value => value === "" || /[\p{L}\p{N}]/u.test(value), "chars"));

const type = z.string().refine(
  (value): value is (typeof projectTypeIds)[number] => (projectTypeIds as readonly string[]).includes(value),
  "required",
);

const message = z.string()
  .transform(prepareMessage)
  .pipe(z.string()
    .min(1, "required")
    .refine(value => charCount(value) >= LIMITS.message.min, "short")
    .refine(value => charCount(value) <= LIMITS.message.maxChars, "long")
    .refine(value => countWords(value) <= LIMITS.message.maxWords, "words")
    .refine(value => !HTML_TAG.test(value), "html")
    .refine(value => !CONTROL_EXCEPT_LINES.test(value) && MESSAGE.test(value), "chars")
    .refine(value => letterCount(value) >= MIN_LETTERS, "letters")
    .refine(value => !REPEATED.some(pattern => pattern.test(value)), "repeated"));

export const contactSchema = z.object({ name, email, company: company.optional().default(""), type, message });

export type ContactInput = z.output<typeof contactSchema>;
export type ContactField = keyof ContactInput;
export type FieldErrors = Partial<Record<ContactField, string>>;

/** True when a value is already past its field's maximum, so the form can say so while typing or right after a paste. */
export function overLimit(field: ContactField, raw: string): boolean {
  switch (field) {
    case "name": return charCount(prepareLine(raw)) > LIMITS.name.max;
    case "company": return charCount(prepareLine(raw)) > LIMITS.company.max;
    case "email": return raw.trim().length > LIMITS.email.max;
    case "message": {
      const { chars, words } = measureMessage(raw);
      return chars > LIMITS.message.maxChars || words > LIMITS.message.maxWords;
    }
    default: return false;
  }
}

/** First error code of each field, e.g. { name: "length", message: "words" }. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as ContactField | undefined;
    // Zod's own codes (wrong type, missing key) map to "required"; ours are the custom messages above.
    const code = issue.code === "invalid_type" ? "required" : issue.message;
    if (field && !out[field]) out[field] = code;
  }
  return out;
}

/** Validate one field on its own (blur, typing after an error). Returns its error code or undefined. */
export function validateField(field: ContactField, value: string): string | undefined {
  const result = contactSchema.shape[field].safeParse(value);
  return result.success ? undefined : fieldErrors(new z.ZodError(result.error.issues.map(issue => ({ ...issue, path: [field] }))))[field];
}

/** Server reply, shared with the form. `ok: true` only ever means the SMTP server accepted the email. */
export type ContactError =
  | "rate_limit" | "duplicate" | "pending" | "unavailable" | "server" | "timeout" | "too_large"
  | "bad_request" | "captcha" | "captcha_unavailable" | "busy" | "rejected";
export type ContactResponse =
  | { ok: true }
  | { ok: false; error: "validation"; fields: FieldErrors }
  | { ok: false; error: ContactError };
