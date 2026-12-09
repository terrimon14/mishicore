import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import { siFacebook, siGithub, siInstagram, siTiktok, siWhatsapp, siYoutube } from "simple-icons";
import Icon from "@/components/Icon";
import Words from "@/components/Words";
import { CONTACT_EMAIL, showPending, socials, whatsappLink, type Social, type SocialId } from "@/content/contact";

/** simple-icons no longer ships LinkedIn's mark; this is LinkedIn's own published glyph. */
const linkedin = "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z";

/** Official marks, and the colour each platform is known by (tuned to read on the obsidian ground). */
const marks: Record<SocialId, { path: string; brand: string; ink: string }> = {
  linkedin: { path: linkedin, brand: "#0A66C2", ink: "#FFFFFF" },
  github: { path: siGithub.path, brand: "#E7E7E7", ink: "#0A0A0A" },
  instagram: { path: siInstagram.path, brand: "#E4405F", ink: "#FFFFFF" },
  youtube: { path: siYoutube.path, brand: "#FF0000", ink: "#FFFFFF" },
  tiktok: { path: siTiktok.path, brand: "#FE2C55", ink: "#FFFFFF" },
  facebook: { path: siFacebook.path, brand: "#0866FF", ink: "#FFFFFF" },
};
const brandStyle = (id: SocialId) => ({ "--brand": marks[id].brand, "--brand-ink": marks[id].ink }) as CSSProperties;

export const Glyph = ({ path, size = 18 }: { path: string; size?: number }) =>
  <svg className="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={path} /></svg>;

export const whatsappGlyph = siWhatsapp.path;

/** wa.me link with the current language's predefined message, or null while no number is set. */
export async function localWhatsappLink() {
  const t = await getTranslations("WhatsApp");
  return whatsappLink(t("message"));
}

/* ───────────── Connect with MishiCore: the social hub ───────────── */

function HubTile({ social, index, description, pending, newTab }: {
  social: Social; index: number; description: string; pending: string; newTab: string;
}) {
  const { id, name, url, label } = social;
  const inner = <>
    <span className="hub-border" aria-hidden="true" />
    <span className="hub-ghost" aria-hidden="true"><Glyph path={marks[id].path} size={180} /></span>
    <span className="hub-top">
      <span className="hub-mark"><Glyph path={marks[id].path} size={24} /></span>
      {url ? <span className="hub-arrow" aria-hidden="true"><Icon name="arrow-up-right" size={18} /></span>
        : <span className="hub-pending">{pending}</span>}
    </span>
    <span className="hub-copy">
      <h3>{name}</h3>
      <span className="hub-text">{description}</span>
      {label && <span className="hub-handle">{label}</span>}
    </span>
  </>;
  return <li className="hub-tile" data-id={id} style={{ ...brandStyle(id), "--n": index } as CSSProperties}>
    {url
      ? <a className="hub-link" href={url} target="_blank" rel="noopener noreferrer" aria-label={`${name}: ${description}${newTab}`}>{inner}</a>
      : <div className="hub-link" data-pending="">{inner}</div>}
  </li>;
}

/** Bento hub of MishiCore's networks. Not rendered in production while none is configured. */
export async function SocialHub() {
  if (!socials.length) return null;
  const t = await getTranslations("Channels");
  return <section id="conecta" className="connect" aria-labelledby="connect-title">
    <header className="connect-head">
      <p className="connect-kicker">{t("kicker")}</p>
      <h2 id="connect-title" className="connect-title"><Words text={t("title")} /></h2>
      <p className="connect-intro">{t("intro")}</p>
    </header>
    <ul className="hub" data-count={socials.length}>
      {socials.map((social, index) => <HubTile social={social} index={index} key={social.id}
        description={t(`networks.${social.id}`)} pending={t("pending")} newTab={t("newTab")} />)}
    </ul>
  </section>;
}

/* ───────────── Footer: "Síguenos" / "Follow us", a row of official marks ───────────── */

/** Monochrome marks that light up amber, with a tooltip naming the platform. Only configured channels. */
export async function FooterSocial() {
  const whatsapp = await localWhatsappLink();
  const links = [
    ...socials.flatMap(({ id, name, url }) => url ? [{ id: id as string, name, url, path: marks[id].path }] : []),
    ...(whatsapp ? [{ id: "whatsapp", name: "WhatsApp", url: whatsapp, path: whatsappGlyph }] : []),
  ];
  if (!links.length) return null;
  const t = await getTranslations("Channels");
  const newTab = t("newTab");
  return <div className="follow">
    <p className="follow-title" id="follow-title">{t("follow")}</p>
    <ul className="social" aria-labelledby="follow-title">
      {links.map(({ id, name, url, path }) => <li key={id}>
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${name}${newTab}`} data-id={id}>
          <Glyph path={path} /><span className="social-tip" aria-hidden="true">{name}</span>
        </a>
      </li>)}
    </ul>
  </div>;
}

/* ───────────── Contact: email line and the WhatsApp alternative ───────────── */

export async function ContactEmail() {
  if (!CONTACT_EMAIL && !showPending) return null;
  const t = await getTranslations("Contact");
  const label = t("emailLabel"), pending = t("emailPending");
  return <p className="contact-mail"><span>{label}</span>
    {CONTACT_EMAIL ? <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> : <em>{pending}</em>}</p>;
}

/** "o" separator and a direct WhatsApp button under the form. */
export async function WhatsAppDirect() {
  const url = await localWhatsappLink();
  if (!url && !showPending) return null;
  const t = await getTranslations("Contact");
  const newTab = (await getTranslations("Channels"))("newTab");
  const content = <><Glyph path={whatsappGlyph} size={20} /><span>{t("whatsapp")}</span></>;
  return <div className="contact-alt">
    <p className="contact-or"><span>{t("or")}</span></p>
    <div className="contact-alt-row">
      {url
        ? <a className="button whatsapp-cta" href={url} target="_blank" rel="noopener noreferrer" data-magnetic>{content}<span className="sr-only">{newTab}</span></a>
        : <span className="button whatsapp-cta" data-pending="" aria-disabled="true">{content}</span>}
      <p className="contact-alt-note">{url ? t("whatsappNote") : t("whatsappMissing")}</p>
    </div>
  </div>;
}
