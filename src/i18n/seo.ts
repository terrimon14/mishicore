import type { Metadata } from "next";
import { defaultLocale, locales, type Locale } from "./routing";

/**
 * Base address for canonical, hreflang and Open Graph URLs. No production domain is assumed:
 * set SITE_URL (for example in the hosting panel) when the site has its real domain. Until then
 * the local address is used, so nothing points to an invented URL.
 */
export const siteUrl = new URL(process.env.SITE_URL?.trim() || "http://localhost:3000");

/** canonical + hreflang alternates for a page that exists in every language. */
export function alternates(locale: Locale, pathFor: (locale: Locale) => string): Metadata["alternates"] {
  return {
    canonical: pathFor(locale),
    languages: {
      ...Object.fromEntries(locales.map(code => [code, pathFor(code)])),
      "x-default": pathFor(defaultLocale),
    },
  };
}
