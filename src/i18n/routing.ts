import { defineRouting } from "next-intl/routing";

/**
 * Languages of the site. Spanish is the default: a visitor without a saved choice lands on /es.
 * The browser's language is not used to guess (localeDetection: false); the visitor's own choice
 * in the switcher is saved in the NEXT_LOCALE cookie and src/proxy.ts honours it on "/".
 */
export const routing = defineRouting({
  locales: ["es", "en"],
  defaultLocale: "es",
  localePrefix: "always",
  localeDetection: false,
  localeCookie: false,
});

export type Locale = (typeof routing.locales)[number];
export const locales = routing.locales;
export const defaultLocale: Locale = routing.defaultLocale;
export const hasLocale = (value: unknown): value is Locale => locales.includes(value as Locale);

/** Cookie that keeps the visitor's language between visits (set by the switcher). */
export const LOCALE_COOKIE = "NEXT_LOCALE";

/** The project pages' folder, as each language reads it in the address bar. */
export const projectsSegment: Record<Locale, string> = { es: "proyectos", en: "projects" };

export const homeHref = (locale: Locale) => `/${locale}`;
export const projectHref = (locale: Locale, slug: string) => `/${locale}/${projectsSegment[locale]}/${slug}`;
/** Open Graph locale codes. */
export const ogLocale: Record<Locale, string> = { es: "es_ES", en: "en_US" };
