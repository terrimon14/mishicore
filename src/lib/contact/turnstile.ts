import "server-only";
import { isTurnstileTestKey, TURNSTILE_ACTION, turnstileSiteKey } from "./turnstile-keys";

/**
 * Server half of Cloudflare Turnstile: every token is checked with Siteverify before anything is
 * sent. The secret key is read from the server environment only (TURNSTILE_SECRET_KEY, no
 * NEXT_PUBLIC_ prefix), so it never reaches the browser bundle.
 */

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const VERIFY_TIMEOUT_MS = 6_000;
/** A token is valid for 5 minutes; Cloudflare enforces it too. */
const TOKEN_MAX_AGE_MS = 5 * 60_000;
const MAX_TOKEN_LENGTH = 2048;

export type TurnstileConfig = { secret: string; hostnames: string[]; testMode: boolean; verifyUrl: string };
export type TurnstileResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "expired" | "hostname" | "action" | "unavailable" };

const warned = new Set<string>();
/** Each configuration problem is logged once per process, not on every request. */
export function warnOnce(key: string, message: string) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[contact] ${message}`);
}

const isLoopback = (host: string) => ["127.0.0.1", "localhost", "[::1]", "::1"].includes(host);

/**
 * Siteverify's address. TURNSTILE_VERIFY_URL exists only for the local test suite (a mock
 * server), so it is honoured only when it points at this machine; anything else is ignored.
 */
function verifyUrl() {
  const custom = process.env.TURNSTILE_VERIFY_URL?.trim();
  if (!custom) return SITEVERIFY;
  try {
    const url = new URL(custom);
    if (/^https?:$/.test(url.protocol) && isLoopback(url.hostname)) return url.href;
  } catch { /* fall through */ }
  warnOnce("verify-url", "TURNSTILE_VERIFY_URL is ignored: only a local test server may replace Siteverify.");
  return SITEVERIFY;
}

/** The hostnames a valid token may come from: the public domain (SITE_URL) plus TURNSTILE_HOSTNAMES. */
function expectedHostnames() {
  const names = new Set<string>();
  try { if (process.env.SITE_URL?.trim()) names.add(new URL(process.env.SITE_URL.trim()).hostname); } catch { /* invalid SITE_URL */ }
  for (const name of (process.env.TURNSTILE_HOSTNAMES ?? "").split(",")) if (name.trim()) names.add(name.trim().toLowerCase());
  if (process.env.NODE_ENV !== "production") { names.add("localhost"); names.add("127.0.0.1"); }
  return [...names];
}

/** Turnstile settings, or null while it cannot protect the form (then the form is "unavailable", never unprotected). */
export function turnstileConfig(): TurnstileConfig | null {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim() ?? "";
  const production = process.env.NODE_ENV === "production";
  if (!secret || !turnstileSiteKey()) {
    warnOnce("keys", "Turnstile is not configured (NEXT_PUBLIC_TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY): the form will not send.");
    return null;
  }
  const testMode = isTurnstileTestKey(secret);
  if (testMode && production) {
    warnOnce("test-keys", "Turnstile test keys are refused in production: set the real keys.");
    return null;
  }
  const hostnames = expectedHostnames();
  if (!hostnames.length) {
    warnOnce("hostnames", "SITE_URL is empty: Turnstile cannot check where tokens come from, so the form will not send.");
    return null;
  }
  return { secret, hostnames, testMode, verifyUrl: verifyUrl() };
}

/** Basic shape check before spending a Siteverify call. */
export const plausibleToken = (token: unknown): token is string =>
  typeof token === "string" && token.length > 0 && token.length <= MAX_TOKEN_LENGTH && /^[\x21-\x7E]+$/.test(token);

/**
 * Asks Cloudflare whether the token is genuine, unused, recent, issued on our hostname and for our
 * action. Any doubt (network error, timeout, Cloudflare error) fails closed.
 */
export async function verifyTurnstile(config: TurnstileConfig, token: string, remoteIp: string | null): Promise<TurnstileResult> {
  const body = new URLSearchParams({ secret: config.secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);

  let data: {
    success?: boolean; hostname?: string; action?: string; challenge_ts?: string; "error-codes"?: string[];
  };
  try {
    const response = await fetch(config.verifyUrl, {
      method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.error("[contact] Turnstile Siteverify answered HTTP", response.status);
      return { ok: false, reason: "unavailable" };
    }
    data = await response.json();
  } catch (error) {
    console.error("[contact] Turnstile Siteverify unreachable:", (error as Error)?.name ?? "Error");
    return { ok: false, reason: "unavailable" };
  }

  const codes = Array.isArray(data["error-codes"]) ? data["error-codes"] : [];
  if (data.success !== true) {
    if (codes.includes("timeout-or-duplicate")) return { ok: false, reason: "expired" };
    if (codes.some(code => code.includes("secret"))) {
      warnOnce("secret", "Turnstile rejected the secret key (TURNSTILE_SECRET_KEY).");
      return { ok: false, reason: "unavailable" };
    }
    if (codes.includes("internal-error") || codes.includes("bad-request")) return { ok: false, reason: "unavailable" };
    return { ok: false, reason: "invalid" };
  }

  // Cloudflare's test secrets answer with placeholder hostname and action: those checks run only with real keys.
  if (config.testMode) return { ok: true };
  if (!data.hostname || !config.hostnames.includes(data.hostname.toLowerCase())) return { ok: false, reason: "hostname" };
  if (data.action !== TURNSTILE_ACTION) return { ok: false, reason: "action" };
  const issued = Date.parse(data.challenge_ts ?? "");
  if (!Number.isFinite(issued) || Date.now() - issued > TOKEN_MAX_AGE_MS) return { ok: false, reason: "expired" };
  return { ok: true };
}
