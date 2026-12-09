import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";

/**
 * Abuse limits for the public contact endpoint, kept in this Node.js process's memory.
 *
 * Every store is bounded (MAX_KEYS) and costs O(1) per request: entries expire lazily when read and
 * a few of the oldest are swept on each write, so nothing walks the whole store. When a store is
 * full, the oldest entry is evicted. A flood of new keys can therefore make the server forget an
 * old counter early (a per-visitor limit "fails open"), but it never blocks unrelated visitors.
 * The site-wide ceilings below do not depend on any key and always hold.
 *
 * Limits of local memory (also in docs/web-contacto-smtp.md): counters reset when the app
 * restarts, several instances would each keep their own, and a determined sender who solves
 * Turnstile many times can still use up the hourly ceiling. A shared store (Redis, a database)
 * would be the next step.
 */

export const QUOTAS = {
  /** Requests per visitor (IP) that reach validation, in a 10-minute window. */
  visitorAttempts: { limit: 5, windowMs: 10 * 60_000 },
  /** Emails accepted by SMTP per sender address, per hour. */
  senderAccepted: { limit: 3, windowMs: 60 * 60_000 },
  /** Site-wide, per hour: Siteverify calls, emails handed to SMTP (successful or not) and emails accepted. */
  siteVerify: 300,
  siteSmtpAttempts: 90,
  siteAccepted: 60,
  /** Verifications and sends running at the same time. */
  inFlight: 4,
  /** Same sender + same message within this time is a duplicate. */
  duplicateMs: 30 * 60_000,
} as const;

const HOUR = 60 * 60_000;
/** Hard cap on the keys of each per-visitor store, so memory stays bounded whatever the traffic. */
const MAX_KEYS = 5_000;
/** An operation that never settles stops counting as "in flight" after this long. */
const STALE_MS = 2 * 60_000;

/** Only a one-way hash of an IP, address, token or message is stored, never the value itself. */
export const hash = (value: string) => createHash("sha256").update(value).digest("base64url").slice(0, 22);
const seconds = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

/** Fixed-window counter per key, bounded and LRU-ordered (a Map keeps insertion order). */
class KeyedWindow {
  private entries = new Map<string, { count: number; reset: number }>();
  constructor(private limit: number, private windowMs: number) {}

  private live(key: string, now: number) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key); // re-inserted below: most recently used goes last
    if (entry.reset <= now) return undefined;
    this.entries.set(key, entry);
    return entry;
  }

  private sweep(now: number) {
    let checked = 0;
    for (const [key, entry] of this.entries) {
      if (++checked > 4) break;
      if (entry.reset <= now) this.entries.delete(key);
    }
  }

  /** Seconds to wait before this key may count again, or 0. Does not count. */
  wait(key: string, now = Date.now()) {
    const entry = this.live(key, now);
    return entry && entry.count >= this.limit ? seconds(entry.reset - now) : 0;
  }

  /** Counts one for this key; returns the seconds to wait if it was already at the limit (then it does not count). */
  hit(key: string, now = Date.now()) {
    this.sweep(now);
    let entry = this.live(key, now);
    if (entry && entry.count >= this.limit) return seconds(entry.reset - now);
    if (!entry) {
      if (this.entries.size >= MAX_KEYS) this.entries.delete(this.entries.keys().next().value as string);
      entry = { count: 0, reset: now + this.windowMs };
      this.entries.set(key, entry);
    }
    entry.count++;
    return 0;
  }

  get size() { return this.entries.size; }
}

/** Sliding one-hour log of a site-wide event. Never holds more than `limit` timestamps. */
class HourlyLog {
  private times: number[] = [];
  constructor(private limit: number) {}
  private prune(now: number) { while (this.times.length && now - this.times[0] >= HOUR) this.times.shift(); }
  /** Seconds until one more event fits, counting `reserved` events already promised, or 0. */
  wait(reserved = 0, now = Date.now()) {
    this.prune(now);
    if (this.times.length + reserved < this.limit) return 0;
    // The entry whose expiry frees the next slot; when only reservations fill the log, retry in a minute.
    const index = this.times.length + reserved - this.limit;
    return index < this.times.length ? seconds(this.times[index] + HOUR - now) : 60;
  }
  add(now = Date.now()) { this.prune(now); if (this.times.length < this.limit) this.times.push(now); }
}

/** Keys remembered for a fixed time. Insertion order is expiry order, so expired keys are swept from the front only. */
class TimedSet {
  private entries = new Map<string, number>();
  constructor(private ttlMs: number) {}
  private sweep(now: number) {
    for (const [key, expires] of this.entries) {
      if (expires > now) break;
      this.entries.delete(key);
    }
  }
  has(key: string, now = Date.now()) {
    this.sweep(now);
    const expires = this.entries.get(key);
    return expires !== undefined && expires > now;
  }
  add(key: string, now = Date.now()) {
    this.sweep(now);
    this.entries.delete(key);
    if (this.entries.size >= MAX_KEYS) this.entries.delete(this.entries.keys().next().value as string);
    this.entries.set(key, now + this.ttlMs);
  }
}

const visitorAttempts = new KeyedWindow(QUOTAS.visitorAttempts.limit, QUOTAS.visitorAttempts.windowMs);
const senderAccepted = new KeyedWindow(QUOTAS.senderAccepted.limit, QUOTAS.senderAccepted.windowMs);
const siteVerify = new HourlyLog(QUOTAS.siteVerify);
const siteSmtpAttempts = new HourlyLog(QUOTAS.siteSmtpAttempts);
const siteAccepted = new HourlyLog(QUOTAS.siteAccepted);
/** Emails SMTP accepted, and emails whose fate is unknown (the connection dropped after sending). */
const accepted = new TimedSet(QUOTAS.duplicateMs);
const uncertain = new TimedSet(QUOTAS.duplicateMs);
/** Turnstile tokens already presented (a token is single-use and valid for 5 minutes). */
const usedTokens = new TimedSet(5 * 60_000);
/** Fingerprints of emails being sent right now, with their start time. */
const sending = new Map<string, number>();
/** Requests currently verifying or sending, including SMTP sends that outlived their HTTP response. */
let active = 0;

/* ───────────── Per visitor ───────────── */

/** Counts one request from this visitor; returns seconds to wait (429) or 0. Visitors without a usable key are not counted. */
export const visitorLimited = (visitorKey: string | null) => visitorKey ? visitorAttempts.hit(visitorKey) : 0;

/** Seconds before this sender address may have another email accepted, or 0. */
export const senderLimited = (email: string) => senderAccepted.wait(hash(email.toLowerCase()));

/* ───────────── Site-wide ───────────── */

/** Seconds to wait before another Siteverify call, or 0 (and the call is counted). */
export function verifyLimited() {
  const wait = siteVerify.wait();
  if (!wait) siteVerify.add();
  return wait;
}

/** Seconds to wait before another email may go to SMTP: accepted ones plus those in flight, and all attempts. */
export function sendLimited() {
  return Math.max(siteAccepted.wait(sending.size), siteSmtpAttempts.wait());
}

/* ───────────── Concurrency ───────────── */

/** Takes a slot for a verification + send, or returns false when QUOTAS.inFlight are already running. */
export function acquireSlot() {
  if (active >= QUOTAS.inFlight) return false;
  active++;
  return true;
}
export const releaseSlot = () => { active = Math.max(0, active - 1); };

/* ───────────── Turnstile tokens ───────────── */

/** Records a token as used. Returns false if it had been presented before (a replay). */
export function claimToken(token: string) {
  const key = hash(token);
  if (usedTokens.has(key)) return false;
  usedTokens.add(key);
  return true;
}

/* ───────────── Duplicates ───────────── */

/** Fingerprint of one submission: same address and same text (ignoring case and spacing). */
export const fingerprint = (email: string, message: string) =>
  hash(`${email.toLowerCase()}\n${message.toLowerCase().replace(/\s+/gu, " ")}`);

/** "accepted": sent in the last 30 min. "pending": being sent now, or its result is unknown. */
export function duplicateState(key: string): "accepted" | "pending" | null {
  const started = sending.get(key);
  if (started !== undefined && Date.now() - started > STALE_MS) sending.delete(key);
  if (accepted.has(key)) return "accepted";
  if (sending.has(key) || uncertain.has(key)) return "pending";
  return null;
}

/** Locks this fingerprint and counts an SMTP attempt, before the send starts. */
export function beginSend(key: string) {
  sending.set(key, Date.now());
  siteSmtpAttempts.add();
}

/** The send's final outcome. Releases the lock; only "accepted" uses the accepted-mail quota. */
export function endSend(key: string, outcome: "accepted" | "rejected" | "uncertain", email: string) {
  sending.delete(key);
  if (outcome === "accepted") {
    accepted.add(key);
    siteAccepted.add();
    senderAccepted.hit(hash(email.toLowerCase()));
  } else if (outcome === "uncertain") {
    uncertain.add(key);
  }
}

/* ───────────── Client identity ───────────── */

export type Visitor = {
  /** Key for the per-visitor limit (hashed), or null when the request carries nothing usable. */
  key: string | null;
  /** The client IP, only when it comes from a proxy header configured as trusted (sent to Siteverify). */
  ip: string | null;
  trusted: boolean;
};

const ipValue = (value: string | null | undefined) => {
  const ip = value?.trim().replace(/^\[|\]$/g, "") ?? "";
  return isIP(ip) ? ip : null;
};

/**
 * Who is asking, as far as it can be known.
 *
 * Any header can be invented by whoever sends the request; only a header that the hosting proxy
 * itself writes (or overwrites) can identify the client. TRUST_PROXY says which one that is:
 *  - unset or "none" (default): nothing is trusted. The first X-Forwarded-For entry (or X-Real-IP)
 *    is used only as a soft key for the per-visitor limit, never sent to Cloudflare and never relied
 *    on: a sender who changes it gets a new bucket. Turnstile and the site-wide limits still apply.
 *  - "x-forwarded-for:N": N proxies of ours each append the address they saw; the client is the
 *    N-th entry from the right (entries further left were written by the client and are ignored).
 *  - a header name ("x-real-ip", "cf-connecting-ip", …): a proxy of ours sets that header and
 *    overwrites any value the client sent.
 * How to find the right value for Hostinger: docs/web-contacto-smtp.md, "IP del visitante".
 */
export function visitor(headers: Headers): Visitor {
  const mode = (process.env.TRUST_PROXY ?? "").trim().toLowerCase();
  const forwarded = (headers.get("x-forwarded-for") ?? "").split(",").map(part => part.trim()).filter(Boolean);
  if (process.env.CONTACT_DEBUG_PROXY === "true") logProxyShape(headers, forwarded);

  if (mode && mode !== "none") {
    const hops = /^x-forwarded-for:(\d{1,2})$/.exec(mode);
    const ip = hops
      ? (Number(hops[1]) >= 1 && forwarded.length >= Number(hops[1]) ? ipValue(forwarded[forwarded.length - Number(hops[1])]) : null)
      : /^[a-z0-9-]+$/.test(mode) ? ipValue(headers.get(mode)) : null;
    if (ip) return { key: hash(`ip:${ip}`), ip, trusted: true };
  }

  const soft = ipValue(forwarded[0]) ?? ipValue(headers.get("x-real-ip"));
  return { key: soft ? hash(`soft:${soft}`) : null, ip: null, trusted: false };
}

/** Diagnostic for setting TRUST_PROXY on a new host: the shape of the proxy headers, addresses masked. */
function logProxyShape(headers: Headers, forwarded: string[]) {
  const mask = (value: string | null | undefined) => {
    if (!value) return "-";
    const v4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(value);
    if (v4) return `${v4[1]}.${v4[2]}.x.x`;
    return value.includes(":") ? `${value.split(":").slice(0, 2).join(":")}:…` : "?";
  };
  console.info("[contact] proxy headers:", JSON.stringify({
    "x-forwarded-for": forwarded.map(mask),
    "x-real-ip": mask(headers.get("x-real-ip")),
    "cf-connecting-ip": mask(headers.get("cf-connecting-ip")),
    "x-forwarded-proto": headers.get("x-forwarded-proto") ?? "-",
  }));
}
