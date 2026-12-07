import type { MetadataRoute } from "next";
import { publishedProjects } from "@/content/projects";
import { homeHref, locales, projectHref, type Locale } from "@/i18n/routing";
import { siteUrl } from "@/i18n/seo";

/** Every page in both languages, each entry listing its alternates (hreflang). Base: SITE_URL. */
export default function sitemap(): MetadataRoute.Sitemap {
  const absolute = (path: string) => new URL(path, siteUrl).href;
  const entry = (pathFor: (locale: Locale) => string, priority: number) => locales.map(locale => ({
    url: absolute(pathFor(locale)),
    changeFrequency: "monthly" as const,
    priority,
    alternates: { languages: Object.fromEntries(locales.map(code => [code, absolute(pathFor(code))])) },
  }));
  return [
    ...entry(homeHref, 1),
    ...publishedProjects.flatMap(project => entry(code => projectHref(code, project.slug), 0.7)),
  ];
}
