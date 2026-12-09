/**
 * Cloudflare Turnstile facts shared by the browser widget and the server check.
 * Nothing secret lives here: the site key is public by design.
 */

/** The action the widget signs and the server expects back from Siteverify. */
export const TURNSTILE_ACTION = "contact";

/**
 * Cloudflare's official test keys ("1x0…AA", "2x0…AB", "3x0…FF" and the "…BB" invisible ones).
 * They always pass or always fail without a real challenge, so they are for development and
 * tests only: in a production build they count as "no key configured".
 * Docs: https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
export const isTurnstileTestKey = (key: string) => /^[123]x0+[A-F]{2}$/.test(key);

/** Public site key for the widget, or null when none is usable in this build. */
export function turnstileSiteKey(): string | null {
  const key = (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "").trim();
  if (!key) return null;
  if (process.env.NODE_ENV === "production" && isTurnstileTestKey(key)) return null;
  return key;
}
