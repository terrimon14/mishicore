import { contactSchema, fieldErrors, type ContactResponse } from "@/lib/contact/schema";
import { clientIp, fingerprint, isDuplicate, rateLimited, remember, siteLimited } from "@/lib/contact/guard";
import { sendContactEmail, smtpConfig } from "@/lib/contact/mail";

/**
 * POST /api/contact: the contact form's only way to send mail. Runs on the Node.js server
 * (Nodemailer needs it); the browser never sees the SMTP settings.
 */

/** Largest accepted body. A full form (1,500-character message) is well under 8 KB. */
const MAX_BYTES = 16 * 1024;
/** A person needs more than this to fill the form; faster means a script. */
const MIN_FILL_MS = 3_000;

const reply = (body: ContactResponse, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
 * Only this site's own pages may post here. Behind the hosting proxy the Host header may be an
 * internal address, so the public domain (SITE_URL) and the forwarded host also count.
 */
function sameOrigin(request: Request) {
  const headers = request.headers;
  if (headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = headers.get("origin");
  if (!origin) return true; // Not sent by every browser; the other checks still apply.
  let originHost: string;
  try { originHost = new URL(origin).host; } catch { return false; }
  const allowed = [headers.get("host"), headers.get("x-forwarded-host")?.split(",")[0]?.trim()];
  try { if (process.env.SITE_URL?.trim()) allowed.push(new URL(process.env.SITE_URL.trim()).host); } catch { /* invalid SITE_URL: ignore */ }
  return allowed.includes(originHost);
}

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

  // Bots: the hidden field is filled, or the form was "filled" faster than a person can.
  // They get a plain success and nothing is sent, so they learn nothing.
  const elapsed = Number(body.elapsed);
  if ((typeof body.website === "string" && body.website !== "") || !Number.isFinite(elapsed) || elapsed < MIN_FILL_MS) {
    return reply({ ok: true }, 200);
  }

  if (rateLimited(clientIp(request.headers))) return reply({ ok: false, error: "rate_limit" }, 429);

  const result = contactSchema.safeParse({
    name: body.name, email: body.email, company: body.company ?? "", type: body.type, message: body.message,
  });
  if (!result.success) return reply({ ok: false, error: "validation", fields: fieldErrors(result.error) }, 422);
  const input = result.data;
  const locale = body.locale === "en" ? "en" : "es";

  const config = smtpConfig();
  if (!config) {
    console.warn("[contact] SMTP is not configured (SMTP_HOST, SMTP_USER, SMTP_PASSWORD): the message was not sent.");
    return reply({ ok: false, error: "unavailable" }, 503);
  }

  const key = fingerprint(input.email, input.message);
  if (isDuplicate(key)) return reply({ ok: false, error: "duplicate" }, 409);
  if (siteLimited()) return reply({ ok: false, error: "rate_limit" }, 429);

  try {
    await sendContactEmail(config, input, locale);
  } catch (error) {
    // Only the error's kind and code: never the credentials, the address or the message.
    const { name, code, responseCode } = (error ?? {}) as { name?: string; code?: string; responseCode?: number };
    console.error("[contact] SMTP send failed:", name ?? "Error", code ?? "", responseCode ?? "");
    return reply({ ok: false, error: "server" }, 502);
  }

  remember(key);
  return reply({ ok: true }, 200);
}
