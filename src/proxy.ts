import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, hasLocale, LOCALE_COOKIE, projectsSegment, type Locale } from "@/i18n/routing";

/**
 * Language routing.
 *  - An address without a language ("/", "/proyectos/mishistock") is sent to the visitor's saved
 *    language (NEXT_LOCALE cookie, set by the switcher) or to Spanish.
 *  - Project pages read naturally in each language: /es/proyectos/… and /en/projects/…
 *    (both are served by app/[locale]/proyectos/[slug]); the other spelling is redirected.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const [, first, second, ...rest] = pathname.split("/");

  if (!hasLocale(first)) {
    const saved = request.cookies.get(LOCALE_COOKIE)?.value;
    const locale: Locale = hasLocale(saved) ? saved : defaultLocale;
    const url = request.nextUrl.clone();
    // Old Spanish project links keep working in the visitor's language.
    const path = first === projectsSegment.es || first === projectsSegment.en
      ? `/${projectsSegment[locale]}/${[second, ...rest].filter(Boolean).join("/")}`.replace(/\/$/, "")
      : pathname === "/" ? "" : pathname;
    url.pathname = `/${locale}${path}`;
    return NextResponse.redirect(url);
  }

  const own = projectsSegment[first];
  const other = projectsSegment[first === "es" ? "en" : "es"];
  if (second === other) {
    const url = request.nextUrl.clone();
    url.pathname = ["", first, own, ...rest].join("/");
    return NextResponse.redirect(url, 308);
  }
  if (second === own && own !== projectsSegment.es) {
    const url = request.nextUrl.clone();
    url.pathname = ["", first, projectsSegment.es, ...rest].join("/");
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

export const config = {
  // Everything except Next's own files, metadata routes and files with an extension (images, the logo).
  matcher: ["/((?!api|_next|_vercel|.*\\.\\w+$).*)"],
};
