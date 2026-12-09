import "server-only";
import { createHash } from "node:crypto";

/**
 * Abuse limits for the public contact endpoint, kept in this Node.js process's memory.
 *
 * Fits a single `next start` process (Hostinger's Node.js hosting). Limitations, documented in
 * docs/web-contacto-smtp.md: the counters reset when the app restarts, and several instances
 * would each keep their own. A shared store (Redis, a database) would be the next step.
 */

const WINDOW = 10 * 60_000;
/** Accepted submissions per IP in WINDOW, and for the whole site in an hour. */
const PER_IP = 5;
const SITE_PER_HOUR = 60;
/** Same sender + same message within this time counts as a duplicate. */
const DUPLICATE_TTL = 30 * 60_000;
/** Hard cap on tracked keys, so the maps cannot grow without limit. */
const MAX_KEYS = 5_000;

const byIp = new Map<string, number[]>();
const site: number[] = [];
const recent = new Map<string, number>();

/** Only a one-way hash of the IP or message is stored, never the value itself. */
const hash = (value: string) => createHash("sha256").update(value).digest("base64url").slice(0, 22);

function prune(now: number) {
  for (const [key, times] of byIp) {
    const kept = times.filter(t => now - t < WINDOW);
    if (kept.length) byIp.set(key, kept); else byIp.delete(key);
  }
  for (const [key, t] of recent) if (now - t > DUPLICATE_TTL) recent.delete(key);
  while (site.length && now - site[0] > 3_600_000) site.shift();
}

/** True while this IP is over its limit. Counts every attempt that reaches validation. */
export function rateLimited(ip: string): boolean {
  const now = Date.now();
  prune(now);
  const key = hash(ip);
  const times = byIp.get(key) ?? [];
  if (times.length >= PER_IP) return true;
  if (byIp.size >= MAX_KEYS && !byIp.has(key)) return true;
  times.push(now);
  byIp.set(key, times);
  return false;
}

/**
 * Site-wide ceiling on emails actually handed to SMTP, so a flood cannot fill the mailbox.
 * Only valid messages count: junk requests cannot use it up and block real visitors.
 */
export function siteLimited(): boolean {
  const now = Date.now();
  prune(now);
  if (site.length >= SITE_PER_HOUR) return true;
  site.push(now);
  return false;
}

/** Fingerprint of one submission: same address and same text (ignoring case and spacing). */
export const fingerprint = (email: string, message: string) =>
  hash(`${email.toLowerCase()}\n${message.toLowerCase().replace(/\s+/gu, " ")}`);

export const isDuplicate = (key: string) => {
  const t = recent.get(key);
  return t !== undefined && Date.now() - t < DUPLICATE_TTL;
};

/** Remember a submission only once it has really been sent. */
export function remember(key: string) {
  if (recent.size >= MAX_KEYS) recent.delete(recent.keys().next().value as string);
  recent.set(key, Date.now());
}

/** Client IP as the hosting proxy reports it. A spoofed header can only move a sender between buckets. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
