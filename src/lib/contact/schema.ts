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
/** Letters, numbers, spaces and the usual business signs: "MishiCore S.R.L.", "A&B Ltda.", "Yahoo!", "Café (Sucre) #2", "Marca®". */
const COMPANY = /^[\p{L}\p{M}\p{N} .,&'’"!?()\-/+#:@_·°ºª®©™]*$/u;
/**
 * Message: letters, numbers, spaces and line breaks, punctuation, currency and maths signs
 * (+ = < > ± × ÷ ← →), plus ^ ` ° © ® ™ № ✓ ✔. No emoji, pictographs or control codes.
 */
const MESSAGE = /^[\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{Sc}\p{Sm}\n\t^`´¨°©®™№℃✓✔]*$/u;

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
    .pipe(z.email("format")));

const company = z.string()
  .transform(prepareLine)
  .pipe(z.string()
    .refine(value => charCount(value) <= LIMITS.company.max, "length")
    .refine(value => !CONTROL.test(value) && !HTML_TAG.test(value), "chars")
    .regex(COMPANY, "chars"));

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
    .refine(value => !CONTROL_EXCEPT_LINES.test(value) && MESSAGE.test(value), "chars"));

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
