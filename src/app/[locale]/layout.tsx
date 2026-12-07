import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { getTranslations } from "next-intl/server";
import "@fontsource-variable/sora";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import { brand, logo } from "@/content/site";
import { hasLocale, locales, ogLocale } from "@/i18n/routing";
import { siteUrl } from "@/i18n/seo";
import "../globals.css";

/** Both languages are prerendered: /es and /en. */
export function generateStaticParams() {
  return locales.map(locale => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await rootLocale();
  if (!hasLocale(locale)) return {};
  const t = await getTranslations("Meta");
  return {
    metadataBase: siteUrl,
    title: t("title"),
    description: t("description"),
    applicationName: brand,
    openGraph: {
      title: t("title"),
      description: t("description"),
      siteName: brand,
      locale: ogLocale[locale],
      alternateLocale: locales.filter(other => other !== locale).map(other => ogLocale[other]),
      type: "website",
      images: [{ url: logo, width: 1261, height: 1247, alt: brand }],
    },
    icons: { icon: logo, apple: logo },
    other: { "page-type": "software", "site-kind": "software" },
  };
}

export const viewport: Viewport = { themeColor: "#0A0A0A", colorScheme: "dark" };

/** sessionStorage key written by components/LangSwitch.tsx. */
const KEY = "mc-lang";
// Head, before first paint. The hero entrance runs only when this line has run (no JavaScript:
// content is simply visible). After a language switch the page stays transparent until the
// document is parsed, then returns to the section the reader was on and fades in.
const boot = `(function(){var d=document.documentElement;d.classList.add('m-enter');try{var s=sessionStorage.getItem('${KEY}');if(!s)return;sessionStorage.removeItem('${KEY}');d.setAttribute('data-lang-in','');var r=JSON.parse(s);var f=function(){d.removeAttribute('data-lang-in')};document.addEventListener('DOMContentLoaded',function(){try{var e=r.path===location.pathname&&r.id&&document.getElementById(r.id);if(e)scrollTo({top:Math.max(0,e.getBoundingClientRect().top+scrollY-r.offset),behavior:'instant'})}catch(x){}requestAnimationFrame(function(){requestAnimationFrame(f)});setTimeout(f,240)})}catch(x){}})()`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await rootLocale();
  if (!hasLocale(locale)) notFound();
  return <html lang={locale} data-type="software" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: boot }} /></head>
    <body>{children}</body>
  </html>;
}
