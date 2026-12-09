/**
 * MishiCore's official contact channels, in one place.
 *
 * The real values live in `web/.env.local` (copy `web/.env.example`), or in the hosting panel's
 * environment variables for production. Nothing here is invented:
 *  - a channel with a valid value is shown with its live link;
 *  - a social network without a value is never rendered (no gaps, no dead buttons);
 *  - WhatsApp and the email, without a value, are drawn in development (`npm run dev`) marked
 *    "Pendiente de configurar" / "Not configured yet" and without any link; in production they are not rendered.
 * Next.js inlines NEXT_PUBLIC_* values when it compiles: after changing them, restart
 * `npm run dev` or run the build again.
 */

/** Show an unconfigured WhatsApp / email as a labelled, linkless placeholder (development only). */
export const showPending = process.env.NODE_ENV !== "production";

/* ----- WhatsApp ----- */

/** Business number in international format, digits only (country code + number, 8 to 15 digits). */
const whatsappNumber = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "").replace(/\D/g, "");
const hasWhatsapp = /^\d{8,15}$/.test(whatsappNumber);

/* The predefined message of each language lives in messages/<locale>.json (WhatsApp.message). */

/** wa.me link with the message encoded, or null while no valid number is configured. */
export const whatsappLink = (message: string): string | null =>
  hasWhatsapp ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}` : null;

/* ----- Email ----- */

const email = (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim();
/** Business mailbox, or null while none is configured. */
export const CONTACT_EMAIL: string | null = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;

/* ----- Social networks ----- */

export type SocialId = "instagram" | "facebook" | "tiktok" | "linkedin" | "github" | "youtube";

export type Social = {
  id: SocialId;
  name: string;
  /** Live profile URL, or null while it is pending. */
  url: string | null;
  /** Short readable address ("linkedin.com/company/…") for configured profiles. */
  label: string | null;
};

/** Accept only real https profile URLs; anything else (empty, "#", a bare handle) is ignored. */
const profile = (value: string | undefined) => {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const label = (url.hostname.replace(/^www\./, "") + url.pathname).replace(/\/$/, "");
    return { url: url.href, label };
  } catch { return null; }
};

/** Display order. What each network offers is described in messages (Channels.networks.<id>). */
const networks: Omit<Social, "url" | "label">[] = [
  { id: "facebook", name: "Facebook" },
  { id: "instagram", name: "Instagram" },
  { id: "tiktok", name: "TikTok" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "youtube", name: "YouTube" },
  { id: "github", name: "GitHub" },
];

const urls: Record<SocialId, string | undefined> = {
  linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN,
  github: process.env.NEXT_PUBLIC_SOCIAL_GITHUB,
  instagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM,
  youtube: process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE,
  tiktok: process.env.NEXT_PUBLIC_SOCIAL_TIKTOK,
  facebook: process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK,
};

const allSocials: Social[] = networks.map(network => {
  const found = profile(urls[network.id]);
  return { ...network, url: found?.url ?? null, label: found?.label ?? null };
});

/** Networks to render: only the configured ones. */
export const socials: Social[] = allSocials.filter(social => social.url !== null);
