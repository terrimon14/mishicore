// End-to-end tests of POST /api/contact against the compiled app (`next start`), with local mocks
// for Cloudflare Siteverify and SMTP. Nothing leaves this machine and no real email is sent.
//
//   node tests/contact/run.mjs            builds with a test site key, then runs every phase
//   node tests/contact/run.mjs --no-build reuses the last test build
//
// Needs `openssl` on PATH (Git for Windows ships it) to create throwaway TLS certificates.
// Afterwards run `npm run build` again: the test build carries a fake Turnstile site key.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startSmtpMock, startTurnstileMock } from "./mocks.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const NEXT = path.join(WEB, "node_modules/next/dist/bin/next");
const APP_PORT = 3107, TURNSTILE_PORT = 3108, SMTP_PORT = 3109, SMTP_UNTRUSTED_PORT = 3110;
const BASE = `http://localhost:${APP_PORT}`;
/** Site key baked into the test build: real-key shaped, not one of Cloudflare's test keys. */
const SITE_KEY = "0x4AAAAAAAContactTestsSiteKey";
const SECRET = "0x4AAAAAAAContactTestsSecretKey";
const SMTP_PASSWORD = "test-only-password";

/* ───────────── Certificates ───────────── */

const certDir = fs.mkdtempSync(path.join(os.tmpdir(), "mishicore-contact-"));
const openssl = (...args) => {
  const run = spawnSync("openssl", args, { cwd: certDir, encoding: "utf8" });
  if (run.status !== 0) throw new Error(`openssl ${args[0]} failed: ${run.stderr}`);
};
fs.writeFileSync(path.join(certDir, "san.cnf"), "subjectAltName=DNS:localhost\n");
openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "ca.key", "-out", "ca.pem", "-days", "2", "-subj", "/CN=MishiCore Test CA");
openssl("req", "-newkey", "rsa:2048", "-nodes", "-keyout", "leaf.key", "-out", "leaf.csr", "-subj", "/CN=localhost");
openssl("x509", "-req", "-in", "leaf.csr", "-CA", "ca.pem", "-CAkey", "ca.key", "-CAcreateserial", "-out", "leaf.pem", "-days", "2", "-extfile", "san.cnf");
openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", "self.key", "-out", "self.pem", "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost");
const read = name => fs.readFileSync(path.join(certDir, name));

/* ───────────── Build ───────────── */

if (!process.argv.includes("--no-build")) {
  console.log("Building with the test site key…");
  const build = spawnSync(process.execPath, [NEXT, "build", "--webpack"], {
    cwd: WEB, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_TURNSTILE_SITE_KEY: SITE_KEY },
  });
  if (build.status !== 0) process.exit(1);
}

/* ───────────── Mocks and app ───────────── */

const turnstile = await startTurnstileMock({ port: TURNSTILE_PORT, secret: SECRET });
const smtp = await startSmtpMock({ port: SMTP_PORT, key: read("leaf.key"), cert: read("leaf.pem") });
const untrusted = await startSmtpMock({ port: SMTP_UNTRUSTED_PORT, key: read("self.key"), cert: read("self.pem") });

const baseEnv = {
  SITE_URL: BASE, NEXT_PUBLIC_TURNSTILE_SITE_KEY: SITE_KEY,
  SMTP_HOST: "localhost", SMTP_PORT: String(SMTP_PORT), SMTP_SECURE: "true",
  SMTP_USER: "web@mishicore.test", SMTP_PASSWORD, CONTACT_TO_EMAIL: "contacto@mishicore.test",
  TURNSTILE_SECRET_KEY: SECRET, TURNSTILE_VERIFY_URL: `http://127.0.0.1:${TURNSTILE_PORT}/siteverify`,
  TURNSTILE_HOSTNAMES: "", TRUST_PROXY: "", CONTACT_DEBUG_PROXY: "",
  NODE_EXTRA_CA_CERTS: path.join(certDir, "ca.pem"),
};

let app = null, logs = "";
async function startApp(env = {}) {
  logs = "";
  app = spawn(process.execPath, [NEXT, "start", "-p", String(APP_PORT)], {
    cwd: WEB, env: { ...process.env, ...baseEnv, ...env }, stdio: ["ignore", "pipe", "pipe"],
  });
  app.stdout.on("data", chunk => { logs += chunk; });
  app.stderr.on("data", chunk => { logs += chunk; });
  for (let i = 0; i < 200; i++) {
    try { if ((await fetch(`${BASE}/api/contact`)).status === 405) return; } catch { /* not up yet */ }
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error("the app did not start:\n" + logs);
}
async function stopApp() {
  if (!app) return;
  const exited = new Promise(resolve => app.once("exit", resolve));
  app.kill();
  await exited;
  app = null;
}

/* ───────────── Requests and checks ───────────── */

let counter = 0;
const nextIp = () => { counter++; return `10.${(counter >> 16) & 255}.${(counter >> 8) & 255}.${counter & 255}`; };
const unique = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;
const form = (extra = {}) => {
  const id = unique();
  return {
    name: "María José O'Neil-Peña", email: `cliente-${id}@empresa.test`, company: "MishiCore S.R.L.", type: "web",
    message: `Necesitamos una web corporativa con catálogo y panel de administración. Ref ${id}.`,
    website: "", locale: "es", turnstileToken: `ok-${id}`, ...extra,
  };
};

async function post(body, { ip = nextIp(), headers = {}, raw } = {}) {
  const started = Date.now();
  const response = await fetch(`${BASE}/api/contact`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(ip ? { "x-forwarded-for": ip } : {}), ...headers },
    body: raw ?? JSON.stringify(body),
  });
  let json = null;
  try { json = await response.json(); } catch { /* not JSON */ }
  return { status: response.status, json, retryAfter: Number(response.headers.get("retry-after") ?? 0), ms: Date.now() - started };
}

let passed = 0, failed = 0;
function check(label, ok, detail = "") {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || !detail ? "" : `  → ${detail}`}`);
}
const show = result => `${result.status} ${JSON.stringify(result.json)}${result.retryAfter ? ` retry-after ${result.retryAfter}` : ""}`;
async function expect(label, body, status, test, options) {
  const result = await post(body, options);
  check(label, result.status === status && (!test || (result.json && test(result.json, result))), show(result));
  return result;
}
const phase = title => console.log(`\n── ${title} ──`);
/**
 * Realistic text of exactly `n` characters (or `n` words), built from varied words so it trips
 * none of the repetition rules. Options: accented words, or words with letters outside the BMP.
 */
function fill(n, { words = false, accents = false, astral = false } = {}) {
  // Short words for a word count (200 stay under 1500 characters), long ones for a character count
  // (1500 characters stay under 200 words).
  const pool = words ? ["web", "app", "menú", "pago", "datos", "ruta", "panel", "stock", "venta"]
    : astral ? ["𝒜utomatización", "plataforma𝒷", "integración", "𝒞atálogos", "inventario"]
    : accents ? ["facturación", "catálogo", "integración", "módulo", "automatización", "página", "envío"]
    : ["plataforma", "inventario", "facturación", "integración", "reportería", "automatizar", "comercio"];
  const out = [];
  for (let i = 0; out.join(" ").length < n * 2 + 20 || out.length < n; i++) out.push(pool[(i * 7) % pool.length] + (i % 3 ? "" : "s"));
  if (words) return out.slice(0, n).join(" ");
  const chars = Array.from(out.join(" ")).slice(0, n);
  if (chars.at(-1) === " ") chars[chars.length - 1] = "a";
  return chars.join("");
}

try {
  /* ── A. The 35 original cases (SMTP not configured), plus Unicode and counting ── */
  phase("A. Validación y peticiones (SMTP sin configurar)");
  await startApp({ SMTP_PASSWORD: "" });
  const v = () => form();
  const cases = [
    ["1 valid → 503 unavailable", v(), 503, j => j.error === "unavailable"],
    ["2 honeypot filled → 400 visible error (was a fake 200)", { ...v(), website: "http://spam" }, 400, j => j.error === "rejected"],
    ["3 fast fill no longer rejected (was a fake 200) → 503", { ...v(), elapsed: 500 }, 503],
    ["4 name with digits", { ...v(), name: "Juan123" }, 422, j => j.fields.name === "chars"],
    ["5 name 1 char", { ...v(), name: "J" }, 422, j => j.fields.name === "length"],
    ["6 name 61 chars", { ...v(), name: "A".repeat(61) }, 422, j => j.fields.name === "length"],
    ["7 name with emoji", { ...v(), name: "Ana 😀" }, 422, j => j.fields.name === "chars"],
    ["8 name ñ, accents, apostrophe, hyphen ok", { ...v(), name: "Íñigo D’Arcy-Núñez" }, 503],
    ["9 email header injection", { ...v(), email: "a@b.com\r\nBcc: victim@x.com" }, 422, j => j.fields.email === "format"],
    ["10 email bad format", { ...v(), email: "cliente@" }, 422, j => j.fields.email === "format"],
    ["11 email 255 chars", { ...v(), email: "a".repeat(245) + "@empresa.com" }, 422, j => j.fields.email === "length"],
    ["12 email empty", { ...v(), email: "" }, 422, j => j.fields.email === "required"],
    ["13 company with HTML", { ...v(), company: "<b>ACME</b>" }, 422, j => j.fields.company === "chars"],
    ["14 company 81 chars", { ...v(), company: "C".repeat(81) }, 422, j => j.fields.company === "length"],
    ["15 company empty ok", { ...v(), company: "" }, 503],
    ["16 type manipulated (ai)", { ...v(), type: "ai" }, 422, j => j.fields.type === "required"],
    ["17 type missing", { ...v(), type: undefined }, 422, j => j.fields.type === "required"],
    ["18 message 9 chars", { ...v(), message: "Hola, web" }, 422, j => j.fields.message === "short"],
    ["19 message 201 words", { ...v(), message: Array(201).fill("ok").join(" ") }, 422, j => j.fields.message === "words"],
    ["20 message 200 words ok (varied words: one word 200 times is now abuse)", { ...v(), message: fill(200, { words: true }) }, 503],
    ["21 message 1501 chars", { ...v(), message: "a".repeat(1501) }, 422, j => j.fields.message === "long"],
    ["22 message 1500 chars ok (varied text: one letter 1500 times is now abuse)", { ...v(), message: fill(1500) }, 503],
    ["23 message <script>", { ...v(), message: "Hola <script>alert(1)</script> equipo" }, 422, j => j.fields.message === "html"],
    ["24 message emoji", { ...v(), message: "Queremos una app 🚀 para inventario" }, 422, j => j.fields.message === "chars"],
    ["25 message control char", { ...v(), message: "Hola equipo\u0007, una consulta" }, 422, j => j.fields.message === "chars"],
    ["26 message punctuation & lines ok", { ...v(), message: "¿Precio? 1.500 $ / mes.\n- Ítem 1: «stock»\n- 50% (aprox.)" }, 503],
    ["27 non-object JSON", null, 400, null, { raw: "[1,2]" }],
    ["28 broken JSON", null, 400, null, { raw: "{nope" }],
    ["29 wrong content type", null, 415, null, { raw: "name=x", headers: { "content-type": "text/plain" } }],
    ["30 body over 16 KB", { ...v(), message: "a".repeat(20000) }, 413],
    ["31 cross-site origin", v(), 403, null, { headers: { origin: "https://evil.example" } }],
    ["32 sec-fetch-site cross-site", v(), 403, null, { headers: { "sec-fetch-site": "cross-site" } }],
    ["33 same origin header ok", v(), 503, null, { headers: { origin: BASE } }],
  ];
  for (const [label, body, status, test, options] of cases) await expect(label, body, status, test, options);
  {
    const ip = "10.250.250.7";
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await post(v(), { ip }));
    const last = results.at(-1);
    check("34 rate limit same IP: 6th → 429 with Retry-After",
      last.status === 429 && last.retryAfter > 0 && results.slice(0, 5).every(r => r.status !== 429), results.map(r => r.status).join(","));
  }
  {
    const get = await fetch(`${BASE}/api/contact`);
    check("35 GET → 405", get.status === 405, String(get.status));
  }

  const nfd = "\u{301}"; // combining acute accent: "e" + this is "é" in 2 UTF-16 units, 1 character after NFC
  const unicode = [
    ["U1 name with zero-width space", { ...v(), name: "Ana\u{200B}María" }, 422, j => j.fields.name === "chars"],
    ["U2 name with RTL override", { ...v(), name: "Ana \u{202E}aíraM" }, 422, j => j.fields.name === "chars"],
    ["U3 email with zero-width space", { ...v(), email: "ana\u{200B}@empresa.test" }, 422, j => j.fields.email === "format"],
    ["U4 company with bidi isolate", { ...v(), company: "ACME\u{2067} S.A." }, 422, j => j.fields.company === "chars"],
    ["U5 message with RTL override", { ...v(), message: "Necesito una web \u{202E}etnegru" }, 422, j => j.fields.message === "chars"],
    ["U6 message with bidi isolate", { ...v(), message: "Necesito una web \u{2066}urgente\u{2069} ya" }, 422, j => j.fields.message === "chars"],
    ["U7 message with a BOM inside (a leading one is trimmed away)", { ...v(), message: "Necesito una\uFEFF web corporativa" }, 422, j => j.fields.message === "chars"],
    ["U8 message with soft hyphen", { ...v(), message: "Necesito una web corpo\u{AD}rativa" }, 422, j => j.fields.message === "chars"],
    ["N1 name 60 decomposed accents (120 UTF-16 units) ok", { ...v(), name: ("e" + nfd).repeat(60) }, 503],
    ["N2 name 61 decomposed accents → length", { ...v(), name: ("e" + nfd).repeat(61) }, 422, j => j.fields.name === "length"],
    ["N3 message 1500 decomposed-accent characters ok", { ...v(), message: fill(1500, { accents: true }).normalize("NFD") }, 503],
    ["N4 message 1501 decomposed-accent characters → long", { ...v(), message: fill(1501, { accents: true }).normalize("NFD") }, 422, j => j.fields.message === "long"],
    ["N5 message 1500 characters with astral letters (more UTF-16 units) ok", { ...v(), message: fill(1500, { astral: true }) }, 503],
    ["N6 message with CRLF line breaks ok", { ...v(), message: "Línea uno del pedido\r\nLínea dos\r\nLínea tres" }, 503],
    ["N7 message with © ® ™ → ± × ok", { ...v(), message: "Marca® y logo© de Café™ → precio ±10% × 2 ✓" }, 503],
    ["N8 name with initials and middle dot ok", { ...v(), name: "J. R. Gabriel·la Martínez" }, 503],
    ["N9 company with ! # ® now refused (only . , - ' & ( ) allowed)", { ...v(), company: "Yahoo! & Co. (Sucre) #2 Marca®" }, 422, j => j.fields.company === "chars"],
    // Live-restriction rules (shared with the form), checked again by the server.
    ["R1 name with $ % # @ * =", { ...v(), name: "Ana$%#@*=" }, 422, j => j.fields.name === "chars"],
    ["R2 name with digits inside", { ...v(), name: "Ana 3 Pérez" }, 422, j => j.fields.name === "chars"],
    ["R3 company MishiCore S.R.L. ok", { ...v(), company: "MishiCore S.R.L." }, 503],
    ["R4 company Empresa 360 ok", { ...v(), company: "Empresa 360" }, 503],
    ["R5 company García & Asociados ok", { ...v(), company: "García & Asociados" }, 503],
    ["R6 company O’Higgins (Sucre), S.A. ok", { ...v(), company: "O’Higgins (Sucre), S.A." }, 503],
    ["R7 company with $", { ...v(), company: "ACME $" }, 422, j => j.fields.company === "chars"],
    ["R8 company with % * =", { ...v(), company: "A=B 50% *" }, 422, j => j.fields.company === "chars"],
    ["R9 company with braces", { ...v(), company: "{ACME}" }, 422, j => j.fields.company === "chars"],
    ["R10 company with emoji", { ...v(), company: "ACME 🚀" }, 422, j => j.fields.company === "chars"],
    ["R11 company only punctuation", { ...v(), company: "..." }, 422, j => j.fields.company === "chars"],
    ["R12 email usuario+trabajo@gmail.com ok", { ...v(), email: "usuario+trabajo@gmail.com" }, 503],
    ["R13 email o'brien.d-x_y@sub.dominio.bo ok", { ...v(), email: "o'brien.d-x_y@sub.dominio.bo" }, 503],
    ["R14 email with two @ in a row", { ...v(), email: "a@@empresa.com" }, 422, j => j.fields.email === "format"],
    ["R15 email with two @", { ...v(), email: "a@b@empresa.com" }, 422, j => j.fields.email === "format"],
    ["R16 email without domain dot", { ...v(), email: "ana@empresa" }, 422, j => j.fields.email === "format"],
    ["R17 email domain label ending in hyphen", { ...v(), email: "ana@empresa-.com" }, 422, j => j.fields.email === "format"],
    ["R18 email domain label starting with hyphen", { ...v(), email: "ana@-empresa.com" }, 422, j => j.fields.email === "format"],
    ["R19 email with a space inside", { ...v(), email: "ana perez@empresa.com" }, 422, j => j.fields.email === "format"],
    ["R20 email with emoji", { ...v(), email: "ana😀@empresa.com" }, 422, j => j.fields.email === "format"],
    ["R21 email with a domain label over 63 chars", { ...v(), email: `ana@${"d".repeat(64)}.com` }, 422, j => j.fields.email === "format"],
    ["R22 message only symbols", { ...v(), message: "$ %% ¡¿ !! ?? ++ ==" }, 422, j => j.fields.message === "letters"],
    ["R23 message only numbers", { ...v(), message: "1234567890 123" }, 422, j => j.fields.message === "letters"],
    ["R24 message only numbers and symbols", { ...v(), message: "100 $ + 200 % = 300 !" }, 422, j => j.fields.message === "letters"],
    ["R25 message only spaces", { ...v(), message: "            " }, 422, j => j.fields.message === "required"],
    ["R26 message with !!!!!!!!", { ...v(), message: "Hola equipo!!!!!!!! necesito ayuda" }, 422, j => j.fields.message === "repeated"],
    ["R27 message with aaaaaaa", { ...v(), message: "aaaaaaa necesito una web" }, 422, j => j.fields.message === "repeated"],
    ["R28 message with jajajajajajaja", { ...v(), message: "jajajajajajaja necesito una web" }, 422, j => j.fields.message === "repeated"],
    ["R29 message with one word 5 times in a row", { ...v(), message: "web web web web web por favor" }, 422, j => j.fields.message === "repeated"],
    ["R30 message with 1000000 and short repeats ok", { ...v(), message: "Presupuesto 1000000 Bs, plazo 3 meses... ¿Es posible?? Gracias!!" }, 503],
    ["R31 message with commercial signs ok", { ...v(), message: "¡Urgente! Precio: $500 – 50% (aprox.) → entrega 2×; IVA ±13% «stock» #3 @equipo" }, 503],
    ["R32 message with <b> tag", { ...v(), message: "Hola <b>equipo</b>, una web" }, 422, j => j.fields.message === "html"],
  ];
  for (const [label, body, status, test, options] of unicode) await expect(label, body, status, test, options);
  await stopApp();

  /* ── B. Turnstile and SMTP ── */
  phase("B. Turnstile, confirmación y duplicados");
  await startApp();
  {
    const body = form({ message: `Presupuesto: a < b & "c" para la web. Ref ${unique()}` });
    await expect("B1 valid token → 200 only after SMTP accepts", body, 200, j => j.ok === true);
    // The HTML part is quoted-printable: undo its soft line breaks before searching it.
    const mail = (smtp.control.messages.at(-1) ?? "").replace(/=\r\n/g, "");
    check("B1 mail: From is the mailbox, To fixed, Reply-To the visitor, HTML escaped",
      smtp.control.messages.length === 1 && /^From: "?Web MishiCore"? <web@mishicore\.test>/m.test(mail)
      && /^To: contacto@mishicore\.test/m.test(mail) && new RegExp(`^Reply-To: .*<${body.email.replace(/[.]/g, "\\.")}>`, "m").test(mail)
      && mail.includes("a &lt; b &amp; &quot;c&quot;"), mail.slice(0, 300));
    const callsBefore = turnstile.calls.length;
    await expect("B2 token reused → 403, refused before Siteverify", { ...form(), turnstileToken: body.turnstileToken }, 403, j => j.error === "captcha");
    check("B2 reuse did not reach Siteverify", turnstile.calls.length === callsBefore, `${turnstile.calls.length - callsBefore} calls`);
  }
  await expect("B3 token missing → 400", { ...form(), turnstileToken: undefined }, 400, j => j.error === "captcha");
  await expect("B4 token invalid → 403", form({ turnstileToken: `invalid-${unique()}` }), 403, j => j.error === "captcha");
  await expect("B5 token expired/duplicate at Cloudflare → 403", form({ turnstileToken: `expired-${unique()}` }), 403, j => j.error === "captcha");
  await expect("B6 token issued over 5 min ago → 403", form({ turnstileToken: `old-${unique()}` }), 403, j => j.error === "captcha");
  await expect("B7 wrong hostname → 403", form({ turnstileToken: `host-${unique()}` }), 403, j => j.error === "captcha");
  await expect("B8 wrong action → 403", form({ turnstileToken: `action-${unique()}` }), 403, j => j.error === "captcha");
  await expect("B9 Siteverify down (HTTP 500) → 503, not sent", form({ turnstileToken: `down-${unique()}` }), 503, j => j.error === "captcha_unavailable");
  await expect("B10 Siteverify timeout (>6 s) → 503, not sent", form({ turnstileToken: `slow-${unique()}` }), 503, (j, r) => j.error === "captcha_unavailable" && r.ms < 8_000);
  check("B11 no failed check sent mail", smtp.control.messages.length === 1, `${smtp.control.messages.length} mails`);
  check("B12 untrusted proxy mode: no remoteip sent to Cloudflare", turnstile.calls.every(call => call.remoteip === null));
  {
    const body = form();
    smtp.control.mode = "reject";
    await expect("B13 SMTP rejects (550) → 502, no success shown", body, 502, j => j.error === "server");
    smtp.control.mode = "auth";
    await expect("B14 SMTP login fails (535) → 502", { ...body, turnstileToken: `ok-${unique()}` }, 502, j => j.error === "server");
    smtp.control.mode = "ok";
    await expect("B15 same message after a definite rejection may retry → 200", { ...body, turnstileToken: `ok-${unique()}` }, 200);
    await expect("B16 same message again within 30 min → 409 duplicate", { ...body, turnstileToken: `ok-${unique()}` }, 409, j => j.error === "duplicate");
  }
  {
    smtp.control.mode = "slow";
    const before = smtp.control.messages.length;
    const body = form();
    const pair = await Promise.all([post({ ...body, turnstileToken: `ok-${unique()}` }), post({ ...body, turnstileToken: `ok-${unique()}` })]);
    const statuses = pair.map(r => r.status).sort();
    check("B17 two identical requests at once → one 200, one 409 pending, one email",
      statuses[0] === 200 && statuses[1] === 409 && pair.some(r => r.json?.error === "pending") && smtp.control.messages.length === before + 1,
      pair.map(show).join(" | "));
    const burst = await Promise.all(Array.from({ length: 7 }, () => post(form())));
    const busy = burst.filter(r => r.status === 503 && r.json?.error === "busy");
    check("B18 7 simultaneous sends → extra ones 503 busy with Retry-After 15",
      busy.length >= 3 && busy.every(r => r.retryAfter === 15) && burst.filter(r => r.status === 200).length === 4, burst.map(r => r.status).join(","));
    smtp.control.mode = "ok";
  }
  {
    const email = `repeat-${unique()}@empresa.test`;
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await post(form({ email }))).status);
    const fourth = await post(form({ email }));
    check("B19 one sender: 3 accepted per hour, 4th → 429 with Retry-After",
      statuses.every(s => s === 200) && fourth.status === 429 && fourth.retryAfter > 0, `${statuses.join(",")} then ${show(fourth)}`);
  }
  {
    const before = smtp.control.messages.length;
    await expect("B20 honeypot (autofill) → 400 visible error, never a fake success", form({ website: "Calle Falsa 123" }), 400, j => j.error === "rejected");
    check("B20 honeypot sent nothing", smtp.control.messages.length === before);
  }
  check("B21 logs carry no password, visitor email or message text",
    !logs.includes(SMTP_PASSWORD) && !logs.includes("@empresa.test") && !logs.includes("Necesitamos una web"), logs.slice(-400));
  await stopApp();

  /* ── C. Trusted proxy header and store saturation ── */
  phase("C. IP de confianza (TRUST_PROXY=x-forwarded-for:1) y saturación");
  await startApp({ TRUST_PROXY: "x-forwarded-for:1" });
  {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await post({ ...form(), name: "1" }, { ip: `66.${i}.0.1, 203.0.113.9` }));
    check("C1 spoofed left-hand X-Forwarded-For entries do not escape the limit (6th → 429)",
      results.at(-1).status === 429 && results.slice(0, 5).every(r => r.status === 422), results.map(r => r.status).join(","));
    const before = turnstile.calls.length;
    await expect("C2 valid send", form(), 200, null, { ip: "9.9.9.9, 203.0.113.20" });
    check("C2 remoteip sent to Siteverify is the proxy-appended address", turnstile.calls.at(-1)?.remoteip === "203.0.113.20" && turnstile.calls.length === before + 1,
      JSON.stringify(turnstile.calls.at(-1)));
    await expect("C3 unparsable address falls back to untrusted", form(), 200, null, { ip: "not-an-ip" });
    check("C3 no remoteip sent for an untrusted address", turnstile.calls.at(-1)?.remoteip === null);

    const flood = 5_200;
    let blocked = 0, done = 0;
    const started = Date.now();
    const worker = async () => {
      while (done < flood) {
        const n = done++;
        const r = await post({ ...form(), name: "1" }, { ip: `198.18.${(n >> 8) & 255}.${n & 255}, 100.64.${(n >> 8) & 255}.${n & 255}` });
        if (r.status === 429) blocked++;
      }
    };
    await Promise.all(Array.from({ length: 32 }, worker));
    check(`C4 ${flood} new visitors (store cap 5,000) → none blocked`, blocked === 0, `${blocked} got 429`);
    await expect("C5 after the flood a new visitor is not blocked (422, not 429)", { ...form(), name: "1" }, 422, null, { ip: "203.0.113.200" });
    console.log(`      flood took ${Date.now() - started} ms`);
  }
  await stopApp();

  /* ── D. Site-wide accepted-mail quota ── */
  phase("D. Cuota global de correos aceptados (60/h)");
  await startApp();
  {
    const before = smtp.control.messages.length;
    const statuses = [];
    for (let i = 0; i < 60; i++) statuses.push((await post(form())).status);
    const over = await post(form());
    check("D1 60 accepted, the 61st → 429 with Retry-After (≤ 1 h)",
      statuses.every(s => s === 200) && over.status === 429 && over.retryAfter > 3_000 && over.retryAfter <= 3_600
      && smtp.control.messages.length === before + 60, `${statuses.filter(s => s === 200).length} ok, then ${show(over)}`);
  }
  await stopApp();

  /* ── E. SMTP failures do not use the accepted quota, but attempts are capped ── */
  phase("E. Fallos SMTP: no gastan la cuota de aceptados, pero los intentos tienen tope (90/h)");
  smtp.control.mode = "reject";
  await startApp();
  {
    const statuses = [];
    for (let i = 0; i < 90; i++) statuses.push((await post(form())).status);
    const over = await post(form());
    check("E1 90 rejected sends → 502 each, the 91st → 429", statuses.every(s => s === 502) && over.status === 429 && over.retryAfter > 0,
      `${statuses.filter(s => s === 502).length}×502, then ${show(over)}`);
  }
  smtp.control.mode = "ok";
  await stopApp();

  /* ── F. Timeouts ── */
  phase("F. Tiempos de espera SMTP");
  await startApp();
  {
    smtp.control.mode = "stall-greeting";
    const body = form();
    await expect("F1 server never greets → 502 after the 8 s greeting timeout", body, 502, (j, r) => j.error === "server" && r.ms < 12_000);
    smtp.control.mode = "ok";
    await expect("F2 definite failure released: the same message can be sent", { ...body, turnstileToken: `ok-${unique()}` }, 200);
    smtp.control.mode = "stall-data";
    const silent = form();
    await expect("F3 connection goes silent after the message → 504 'may have been sent'", silent, 504, (j, r) => j.error === "timeout" && r.ms <= 21_500);
    smtp.control.mode = "ok";
    await expect("F4 the uncertain message is held back → 409 pending", { ...silent, turnstileToken: `ok-${unique()}` }, 409, j => j.error === "pending");
  }
  await stopApp();

  /* ── G/H. Certificates ── */
  phase("G. Certificado TLS no válido");
  await startApp({ SMTP_PORT: String(SMTP_UNTRUSTED_PORT) });
  await expect("G1 self-signed certificate → 502, nothing sent", form(), 502, j => j.error === "server");
  check("G1 nothing reached the untrusted server", untrusted.control.messages.length === 0);
  await stopApp();
  await startApp({ SMTP_HOST: "127.0.0.1" });
  await expect("H1 certificate for another host name → 502", form(), 502, j => j.error === "server");
  await stopApp();

  /* ── I. Configuration ── */
  phase("I. Configuración");
  await startApp({ TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA" });
  for (let i = 0; i < 3; i++) await post(form());
  await expect("I1 Cloudflare test secret in production → 503 unavailable", form(), 503, j => j.error === "unavailable");
  check("I1 configuration problem logged once", (logs.match(/test keys are refused/g) ?? []).length === 1, logs.slice(-300));
  await stopApp();
  await startApp({ SITE_URL: "" });
  await expect("I2 SITE_URL empty in production → 503 unavailable", form(), 503, j => j.error === "unavailable");
  await stopApp();
} catch (error) {
  failed++;
  console.error(error);
} finally {
  await stopApp();
  for (const server of [turnstile.server, smtp.server, untrusted.server]) server.close();
  fs.rmSync(certDir, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
