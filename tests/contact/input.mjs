// Live input rules of the contact form: typing, pasting, autofill, mobile keyboards, IME text and
// the cursor. Runs the project's own TypeScript (src/lib/contact/input.ts and schema.ts) directly,
// with Node's type stripping (Node 22.18+), so the form and these tests share one source of rules.
//   node tests/contact/input.mjs
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const src = pathToFileURL(new URL("../../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")).href;
// "@/x" → src/x.ts and extensionless relative imports → .ts (as the Next build resolves them).
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, context, next) {
    if (spec.startsWith("@/")) return next(${JSON.stringify(src)} + spec.slice(2) + ".ts", context);
    if (/^\\.\\.?\\//.test(spec) && !/\\.[a-z]+$/.test(spec) && context.parentURL?.endsWith(".ts")) return next(spec + ".ts", context);
    return next(spec, context);
  }`));

const { filterInput } = await import(src + "lib/contact/input.ts");
const { validateField } = await import(src + "lib/contact/schema.ts");

let passed = 0, failed = 0;
function check(label, ok, detail = "") {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  ${detail}`}`);
}
/** Types `text` one character at a time at the end of the field, as a keyboard does. */
function type(field, text, start = "") {
  let value = start, blockedAny = false;
  for (const ch of Array.from(text)) {
    const raw = value + ch;
    const result = filterInput(field, raw, value, raw.length);
    value = result.value; blockedAny ||= result.blocked;
  }
  return { value, blocked: blockedAny };
}
/** Pastes `text` at `at` in `previous` (or replaces the whole value: autofill). */
function paste(field, previous, text, at = previous.length) {
  const raw = previous.slice(0, at) + text + previous.slice(at);
  return filterInput(field, raw, previous, at + text.length);
}
const autofill = (field, previous, text) => filterInput(field, text, previous, text.length);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Typing
let r = type("name", "María José Ñandú O'Neill-Pérez");
check("T1 name: international name typed in full", r.value === "María José Ñandú O'Neill-Pérez" && !r.blocked, JSON.stringify(r));
r = type("name", "Ana3 $%#@*=😀 Pérez");
check("T2 name: digits, $ % # @ * = and emoji never stay", r.value === "Ana  Pérez" && r.blocked, JSON.stringify(r));
r = type("name", "J. R. Martínez");
check("T3 name: initials with full stops", r.value === "J. R. Martínez" && !r.blocked, JSON.stringify(r));
r = type("company", "García & Asociados (Sucre), S.R.L. 360");
check("T4 company: letters, numbers, & ( ) , . kept", r.value === "García & Asociados (Sucre), S.R.L. 360" && !r.blocked, JSON.stringify(r));
r = type("company", "ACME $%*={}🚀 S.A.");
check("T5 company: $ % * = { } emoji never stay", r.value === "ACME  S.A." && r.blocked, JSON.stringify(r));
r = type("email", "usuario+trabajo@gmail.com");
check("T6 email: usuario+trabajo@gmail.com typed in full", r.value === "usuario+trabajo@gmail.com" && !r.blocked, JSON.stringify(r));
r = type("email", "ana pérez😀@x.com");
check("T7 email: space, accent and emoji keystrokes refused", r.value === "anaprez@x.com" && r.blocked, JSON.stringify(r));
r = type("message", "Hola 👋 equipo, ¿precio? $500 – 50% → ok™");
check("T8 message: emoji dropped, punctuation, currency and signs kept", r.value === "Hola  equipo, ¿precio? $500 – 50% → ok™" && r.blocked, JSON.stringify(r));

// Partial email while typing: every prefix is kept and none shows an error before the field is left.
const partials = ["u", "usuario", "usuario+", "usuario+trabajo", "usuario+trabajo@", "usuario+trabajo@gmail", "usuario+trabajo@gmail."];
check("T9 email: partial addresses are kept as typed", partials.every(p => type("email", p).value === p));

// Pasting
r = paste("name", "Ana ", "M4rí@ José");
check("T10 paste name: disallowed characters removed, rest kept", r.value === "Ana Mrí José" && r.blocked && r.caret === "Ana Mrí José".length, JSON.stringify(r));
r = paste("name", "Ana Pérez", "María ", 4);
check("T11 paste name mid-text: cursor stays after the pasted text", r.value === "Ana María Pérez" && r.caret === null, JSON.stringify(r));
r = paste("name", "Ana Pérez", "Ma4ría ", 4);
check("T12 paste name mid-text with a digit: cursor after the kept text", r.value === "Ana María Pérez" && r.caret === 10 && r.blocked, JSON.stringify(r));
r = paste("email", "", "usuario+trabajo@gmail.com");
check("T13 paste email: valid address kept untouched", r.value === "usuario+trabajo@gmail.com" && !r.blocked, JSON.stringify(r));
r = paste("email", "", "  ana@empresa.com \n");
check("T14 paste email: surrounding spaces and line break dropped (same address)", r.value === "ana@empresa.com" && !r.blocked && r.caret === "ana@empresa.com".length, JSON.stringify(r));
r = paste("email", "ana@", "empresa .com");
check("T15 paste email with an inner space: whole paste refused, nothing rewritten", r.value === "ana@" && r.blocked && r.caret === 4, JSON.stringify(r));
r = paste("email", "", "jöse@empresa.com");
check("T16 paste email with an accent: refused (never turned into jse@…)", r.value === "" && r.blocked, JSON.stringify(r));
r = paste("email", "", "ana\u{200B}@empresa.com");
check("T17 paste email with a zero-width space: refused", r.value === "" && r.blocked, JSON.stringify(r));
r = paste("message", "Necesito ", "una web\u{200B} 🚀 con\u{202E} pagos");
check("T18 paste message: invisible characters and emoji removed", r.value === "Necesito una web  con pagos" && r.blocked, JSON.stringify(r));
const long = "Necesitamos una tienda en línea con pagos y envíos. ".repeat(40);
r = paste("message", "", long);
check("T19 paste message over 1500 characters: nothing cut", r.value === long && !r.blocked && validateField("message", r.value) === "long", JSON.stringify({ length: r.value.length }));
r = paste("name", "", "A".repeat(10) + " " + "B".repeat(60));
check("T20 paste name over 60 characters: nothing cut, length error", r.value.length === 71 && validateField("name", r.value) === "length");

// Autofill and mobile keyboards (the whole value replaced at once)
r = autofill("name", "", "María José Pérez");
check("T21 autofill name kept", r.value === "María José Pérez" && !r.blocked);
r = autofill("company", "", "MishiCore S.R.L.");
check("T22 autofill company kept", r.value === "MishiCore S.R.L." && !r.blocked);
r = autofill("email", "", "usuario+trabajo@gmail.com");
check("T23 autofill email kept", r.value === "usuario+trabajo@gmail.com" && !r.blocked);
r = autofill("email", "an", "ana@empresa.com ");
check("T24 keyboard suggestion with a trailing space (mobile): trimmed, same address", r.value === "ana@empresa.com" && !r.blocked);
r = autofill("name", "", "Pérez 😀 María");
check("T25 autofill name with emoji: emoji removed", r.value === "Pérez  María" && r.blocked);

// IME / composed text: a decomposed accent (e + U+0301) is a letter mark and is kept.
r = type("name", "José");
check("T26 name: decomposed accent kept (composed on submit)", r.value === "José" && !r.blocked && validateField("name", r.value) === undefined, JSON.stringify(r));
r = type("name", "王小明");
check("T27 name: CJK letters (IME) kept", r.value === "王小明" && !r.blocked);
r = type("name", "Ольга Ковальчук");
check("T28 name: Cyrillic letters kept", r.value === "Ольга Ковальчук" && !r.blocked);

// Field rules once the visitor leaves the field (shared with the server).
check("T29 email two @ → format", validateField("email", "a@b@empresa.com") === "format");
check("T30 email invalid domain → format", ["ana@empresa", "ana@-x.com", "ana@x-.com", "ana@x..com"].every(e => validateField("email", e) === "format"));
check("T31 message only symbols → letters", validateField("message", "$$ %% ¡¿ !! ?? ++") === "letters");
check("T32 message only numbers → letters", validateField("message", "1234567890 2024") === "letters");
check("T33 message only symbols and numbers → letters", validateField("message", "100 $ + 200 % = 300") === "letters");
check("T34 message with repeated characters → repeated", validateField("message", "Hola!!!!!!! quiero una web") === "repeated");
check("T35 legitimate message with numbers and short repeats ok",
  validateField("message", "Presupuesto: 1000000 Bs. ¿Es posible?? Gracias!! Plazo 3 meses.") === undefined);
check("T36 company only punctuation → chars", validateField("company", "...") === "chars");
check("T37 company optional: empty ok", validateField("company", "") === undefined);
check("T38 the select is never filtered", same(filterInput("type", "web", "", 3), { value: "web", blocked: false, caret: null }));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
