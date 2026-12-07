"use client";

import type { MouseEvent } from "react";
import { LOCALE_COOKIE, locales, type Locale } from "@/i18n/routing";
import Icon from "./Icon";

/** sessionStorage key read by the restore script in app/[locale]/layout.tsx. */
export const LANG_RESTORE_KEY = "mc-lang";

/** Keep the choice for a year; src/proxy.ts reads it when an address has no language. */
function saveChoice(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

export type LangLinks = Record<Locale, string>;

/**
 * ES / EN switch. Real links (they work without JavaScript); with JavaScript a click:
 *  1. saves the choice for a year (NEXT_LOCALE cookie, read by src/proxy.ts on "/"),
 *  2. remembers the section on screen and how far into it the reader is,
 *  3. slides the amber thumb and fades the page out (160 ms), then opens the other language,
 *     where the layout's inline script puts the reader back in the same place before first paint.
 */
export default function LangSwitch({ locale, links, label, names }: {
  locale: Locale;
  links: LangLinks;
  label: string;
  names: Record<Locale, string>;
}) {
  const go = (event: MouseEvent<HTMLAnchorElement>, target: Locale) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (target === locale) return;
    saveChoice(target);
    const href = links[target];
    const probe = innerHeight * 0.3;
    const parts = [...document.querySelectorAll<HTMLElement>("main#contenido, main > section[id], footer[id], #conecta")];
    const current = parts.filter(part => part.getBoundingClientRect().top <= probe).at(-1) ?? parts[0];
    try {
      sessionStorage.setItem(LANG_RESTORE_KEY, JSON.stringify({
        path: new URL(href, location.href).pathname,
        id: current?.id ?? null,
        offset: current ? current.getBoundingClientRect().top : 0,
      }));
    } catch { /* storage blocked: the new page simply opens at the top */ }
    const root = document.documentElement;
    root.setAttribute("data-lang-to", target);
    root.setAttribute("data-lang-out", "");
    const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => location.assign(href), instant ? 0 : 170);
  };

  return <nav className="lang" aria-label={label} data-locale={locale}>
    <Icon name="globe" size={16} />
    <span className="lang-options">
      <span className="lang-thumb" aria-hidden="true" />
      {locales.map(code => <a key={code} href={links[code]} hrefLang={code} lang={code}
        aria-label={names[code]} aria-current={code === locale ? "true" : undefined}
        onClick={event => go(event, code)}>{code.toUpperCase()}</a>)}
    </span>
  </nav>;
}
