import { acceptEmailInput, keepAllowed, type ContactField } from "./schema";

export type InputResult = {
  /** The value the field keeps. */
  value: string;
  /** Something was removed (name, company, message) or the edit was refused (email). */
  blocked: boolean;
  /** Where the cursor goes when the value differs from what the browser shows, else null. */
  caret: number | null;
};

/**
 * One edit to a form field, whatever produced it: a keystroke, a paste, a mobile keyboard's
 * suggestion or the browser's autofill. `raw` is the field's text after the edit, `previous` the
 * value before it and `cursor` the browser's cursor position after it.
 *
 * Name, company and message drop the characters their field does not accept and keep the cursor
 * right after the text that was typed. Email never rewrites an address character by character
 * (the result could be a different, valid address): spaces around it are dropped, anything else
 * not allowed refuses the edit and keeps the previous value. Nothing is ever cut for length.
 */
export function filterInput(field: ContactField, raw: string, previous: string, cursor: number): InputResult {
  if (field === "type") return { value: raw, blocked: false, caret: null };
  const at = Math.min(Math.max(cursor, 0), raw.length);
  if (field === "email") {
    const accepted = acceptEmailInput(raw);
    if (accepted === null) {
      // The edit inserted (raw.length - previous.length) characters ending at the cursor: put it back where it started.
      return { value: previous, blocked: true, caret: clamp(at - Math.max(0, raw.length - previous.length), previous.length) };
    }
    if (accepted === raw) return { value: raw, blocked: false, caret: null };
    return { value: accepted, blocked: false, caret: clamp(at - (raw.length - raw.trimStart().length), accepted.length) };
  }
  const filtered = keepAllowed(field, raw);
  if (!filtered.blocked) return { value: raw, blocked: false, caret: null };
  return { value: filtered.value, blocked: true, caret: keepAllowed(field, raw.slice(0, at)).value.length };
}

const clamp = (n: number, max: number) => Math.min(Math.max(n, 0), max);
