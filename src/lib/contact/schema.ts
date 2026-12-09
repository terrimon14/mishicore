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
 */

export const LIMITS = {
  name: { min: 2, max: 60 },
  email: { max: 254 },
  company: { max: 80 },
  message: { min: 10, maxChars: 1500, maxWords: 200 },
} as const;

/** Words as a reader counts them: runs of non-space characters. */
export const countWords = (text: string) => text.trim().split(/\s+/u).filter(Boolean).length;

/** Same string in its canonical Unicode form, so "é" typed two ways is one character. */
const normalize = (value: string) => value.normalize("NFC");
/** C0/C1 control characters, plus bidi overrides and zero-width tricks. */
const CONTROL = /[\u0000-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/u;
/** Same, but line breaks and tabs are allowed (message body). */
const CONTROL_EXCEPT_LINES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/u;
/**
 * The start of a tag, closing tag, comment or doctype ("<b", "</", "<!--", "<?xml"). A comparison
 * such as "a < b" is not markup (browsers do not read it as a tag either) and is allowed.
 */
const HTML_TAG = /<[/!?]?[a-z]|<!--/iu;

/** Letters (any language, with accents and ñ) joined by single spaces, apostrophes or hyphens. */
const NAME = /^\p{L}[\p{L}\p{M}]*(?:[ '’-]\p{L}[\p{L}\p{M}]*)*$/u;
/** Letters, numbers, spaces and the usual business signs: "MishiCore S.R.L.", "A&B Ltda.", "Café (Sucre) #2". */
const COMPANY = /^[\p{L}\p{M}\p{N} .,&'’()\-/+#:@]*$/u;
/** Message: letters, numbers, spaces and line breaks, punctuation and common symbols (no emoji or control codes). */
const MESSAGE = /^[\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{Sc}\n\r\t+=<>^|~°%*/\\]*$/u;

const name = z.string()
  .transform(value => normalize(value).trim().replace(/\s+/gu, " "))
  .pipe(z.string()
    .min(1, "required")
    .min(LIMITS.name.min, "length")
    .max(LIMITS.name.max, "length")
    .regex(NAME, "chars"));

const email = z.string()
  // A line break anywhere (even at the ends) is header injection, not a typo: reject before trimming.
  .refine(value => !/[\r\n]/u.test(value), "format")
  .transform(value => normalize(value).trim())
  .pipe(z.string()
    .min(1, "required")
    .max(LIMITS.email.max, "length")
    .refine(value => !CONTROL.test(value), "format")
    .pipe(z.email("format")));

const company = z.string()
  .transform(value => normalize(value).trim().replace(/\s+/gu, " "))
  .pipe(z.string()
    .max(LIMITS.company.max, "length")
    .refine(value => !CONTROL.test(value) && !HTML_TAG.test(value), "chars")
    .regex(COMPANY, "chars"));

const type = z.string().refine(
  (value): value is (typeof projectTypeIds)[number] => (projectTypeIds as readonly string[]).includes(value),
  "required",
);

const message = z.string()
  .transform(value => normalize(value).replace(/\r\n?/gu, "\n").trim())
  .pipe(z.string()
    .min(1, "required")
    .min(LIMITS.message.min, "short")
    .max(LIMITS.message.maxChars, "long")
    .refine(value => countWords(value) <= LIMITS.message.maxWords, "words")
    .refine(value => !HTML_TAG.test(value), "html")
    .refine(value => !CONTROL_EXCEPT_LINES.test(value) && MESSAGE.test(value), "chars"));

export const contactSchema = z.object({ name, email, company: company.optional().default(""), type, message });

export type ContactInput = z.output<typeof contactSchema>;
export type ContactField = keyof ContactInput;
export type FieldErrors = Partial<Record<ContactField, string>>;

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

/** Server reply, shared with the form. */
export type ContactResponse =
  | { ok: true }
  | { ok: false; error: "validation"; fields: FieldErrors }
  | { ok: false; error: "rate_limit" | "duplicate" | "unavailable" | "server" | "too_large" | "bad_request" };
