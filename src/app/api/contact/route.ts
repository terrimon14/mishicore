import { contactSchema, fieldErrors, type ContactResponse } from "@/lib/contact/schema";
import {
  acquireSlot, beginSend, claimToken, duplicateState, endSend, fingerprint, releaseSlot,
  sendLimited, senderLimited, verifyLimited, visitor, visitorLimited,
} from "@/lib/contact/guard";
import { classifySmtpError, SEND_DEADLINE_MS, sendContactEmail, smtpConfig, smtpErrorSummary } from "@/lib/contact/mail";
import { plausibleToken, turnstileConfig, verifyTurnstile, warnOnce } from "@/lib/contact/turnstile";

/**
 * POST /api/contact: the contact form's only way to send mail. Runs on the Node.js server
 * (Nodemailer needs it); the browser never sees the SMTP settings or the Turnstile secret.
 *
 * Order of checks, cheapest first, and nothing that costs a quota before Turnstile has passed:
 * origin → type → size → JSON → honeypot → per-visitor attempts → fields → configuration →
 * token shape → concurrency → Siteverify → duplicates → site and sender quotas → SMTP.
 * `{ ok: true }` is returned only after the SMTP server has accepted the email.
 */

/** Largest accepted body. A full form (1,500-character message plus token) is well under 8 KB. */
const MAX_BYTES = 16 * 1024;

const reply = (body: ContactResponse, status: number, retryAfter?: number) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) },
  });

/** Reads the body up to MAX_BYTES, without ever buffering more than that. */
async function readCapped(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * Stops other websites from posting here through a visitor's browser. Behind the hosting proxy
 * the Host header may be an internal address, so the public domain (SITE_URL) and the forwarded
 * host also count. A request without Origin (not a browser) passes this check: Turnstile is what
 * stops scripts.
 */
function sameOrigin(request: Request) {
  const headers = request.headers;
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = headers.get("origin");
  if (!origin) return true;
  let originHost: string;
  try { originHost = new URL(origin).host; } catch { return false; }
  const allowed = [headers.get("host"), headers.get("x-forwarded-host")?.split(",")[0]?.trim()];
  try { if (process.env.SITE_URL?.trim()) allowed.push(new URL(process.env.SITE_URL.trim()).host); } catch { /* invalid SITE_URL: ignore */ }
  return allowed.includes(originHost);
}

const wait = (ms: number) => new Promise<"deadline">(resolve => { setTimeout(() => resolve("deadline"), ms).unref?.(); });

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply({ ok: false, error: "bad_request" }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return reply({ ok: false, error: "bad_request" }, 415);
  }

  const raw = await readCapped(request);
  if (raw === null) return reply({ ok: false, error: "too_large" }, 413);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ ok: false, error: "bad_request" }, 400);
  }

  // Honeypot: a field people never see or reach. It is a hint, not a verdict, so a filled one gets a
  // visible error (the form keeps the visitor's text), never a fake success.
  if (typeof body.website === "string" && body.website !== "") return reply({ ok: false, error: "rejected" }, 400);

  const client = visitor(request.headers);
  const visitorWait = visitorLimited(client.key);
  if (visitorWait) return reply({ ok: false, error: "rate_limit" }, 429, visitorWait);

  const result = contactSchema.safeParse({
    name: body.name, email: body.email, company: body.company ?? "", type: body.type, message: body.message,
  });
  if (!result.success) return reply({ ok: false, error: "validation", fields: fieldErrors(result.error) }, 422);
  const input = result.data;
  const locale = body.locale === "en" ? "en" : "es";

  const smtp = smtpConfig();
  const captcha = turnstileConfig();
  if (!smtp) warnOnce("smtp", "SMTP is not configured (SMTP_HOST, SMTP_USER, SMTP_PASSWORD): the form will not send.");
  if (!smtp || !captcha) return reply({ ok: false, error: "unavailable" }, 503);

  const token = body.turnstileToken;
  if (!plausibleToken(token)) return reply({ ok: false, error: "captcha" }, 400);
  if (!acquireSlot()) return reply({ ok: false, error: "busy" }, 503, 15);

  let slotHeld = true;
  const release = () => { if (slotHeld) { slotHeld = false; releaseSlot(); } };
  try {
    // A token is single-use: one seen before is refused here, without asking Cloudflare again.
    // (Cloudflare's test keys, development only, hand out one shared dummy token: not tracked.)
    if (!captcha.testMode && !claimToken(token)) return reply({ ok: false, error: "captcha" }, 403);
    const verifyWait = verifyLimited();
    if (verifyWait) return reply({ ok: false, error: "rate_limit" }, 429, verifyWait);
    const check = await verifyTurnstile(captcha, token, client.ip);
    if (!check.ok) {
      return check.reason === "unavailable"
        ? reply({ ok: false, error: "captcha_unavailable" }, 503)
        : reply({ ok: false, error: "captcha" }, 403);
    }

    const key = fingerprint(input.email, input.message);
    const duplicate = duplicateState(key);
    if (duplicate) return reply({ ok: false, error: duplicate === "accepted" ? "duplicate" : "pending" }, 409);
    const quotaWait = Math.max(sendLimited(), senderLimited(input.email));
    if (quotaWait) return reply({ ok: false, error: "rate_limit" }, 429, quotaWait);

    beginSend(key);
    // The send keeps running even if the visitor gets the deadline answer first: its lock and
    // slot are released only when SMTP finishes, so a retry cannot send the same email twice.
    const sending = sendContactEmail(smtp, input, locale).then(
      () => { endSend(key, "accepted", input.email); return "accepted" as const; },
      (error: unknown) => {
        const outcome = classifySmtpError(error);
        endSend(key, outcome, input.email);
        console.error("[contact] SMTP send failed:", smtpErrorSummary(error), `(${outcome})`);
        return outcome;
      },
    ).finally(releaseSlot);
    slotHeld = false; // handed over to `sending`

    const outcome = await Promise.race([sending, wait(SEND_DEADLINE_MS)]);
    if (outcome === "accepted") return reply({ ok: true }, 200);
    if (outcome === "rejected") return reply({ ok: false, error: "server" }, 502);
    // "uncertain" or still running at the deadline: the email may have gone out.
    return reply({ ok: false, error: "timeout" }, 504);
  } finally {
    release();
  }
}
