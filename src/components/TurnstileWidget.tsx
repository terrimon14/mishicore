"use client";

import { useEffect, useRef, useState } from "react";
import { TURNSTILE_ACTION } from "@/lib/contact/turnstile-keys";

/**
 * Cloudflare Turnstile, rendered explicitly. The script (challenges.cloudflare.com) is requested
 * only when the form comes near the viewport, never on first paint. Managed mode: Cloudflare
 * decides whether the visitor just sees a check mark or has to click once.
 *
 * Cloudflare serves api.js unversioned and updates it in place, so it cannot carry an
 * integrity hash; it is loaded from Cloudflare's own origin as their docs require.
 */

type TurnstileApi = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string | undefined;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => { script.remove(); reject(new Error("turnstile")); };
    document.head.append(script);
  }).catch(error => { loading = null; throw error; });
  return loading;
}

/** The widget's colours follow the colour scheme of the place it sits in (the site's dark or light surface). */
const themeOf = (element: HTMLElement) =>
  getComputedStyle(element).colorScheme.includes("dark") ? "dark" : "light";

export type TurnstileCopy = { label: string; loading: string; failed: string };

export default function TurnstileWidget({ siteKey, locale, resetKey, onToken, copy }: {
  siteKey: string;
  locale: string;
  /** Change it to clear the current token and ask for a fresh one (after a token has been used). */
  resetKey: number;
  onToken: (token: string | null) => void;
  copy: TurnstileCopy;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const latest = useRef(onToken);
  const [phase, setPhase] = useState<"waiting" | "ready" | "failed">("waiting");

  useEffect(() => { latest.current = onToken; }, [onToken]);

  useEffect(() => {
    const element = slot.current;
    if (!element) return;
    let cancelled = false;

    const mount = () => loadTurnstile().then(api => {
      if (cancelled || widgetId.current) return;
      widgetId.current = api.render(element, {
        sitekey: siteKey,
        action: TURNSTILE_ACTION,
        theme: themeOf(element),
        language: locale,
        size: "flexible",
        appearance: "always",
        "response-field": false,
        "refresh-expired": "auto",
        callback: (token: string) => latest.current(token),
        "expired-callback": () => latest.current(null),
        "timeout-callback": () => latest.current(null),
        "error-callback": () => { latest.current(null); return false; },
      });
      setPhase("ready");
    }, () => { if (!cancelled) setPhase("failed"); });

    // Load once the form is near the screen (or right away where IntersectionObserver is missing).
    let observer: IntersectionObserver | undefined;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); mount(); }
      }, { rootMargin: "600px 0px" });
      observer.observe(element);
    } else mount();

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = undefined;
    };
  }, [siteKey, locale]);

  useEffect(() => {
    if (!resetKey || !widgetId.current) return;
    window.turnstile?.reset(widgetId.current);
    latest.current(null);
  }, [resetKey]);

  return (
    <div className="captcha" data-phase={phase} role="group" aria-label={copy.label}>
      <div ref={slot} className="captcha-slot" />
      {phase !== "ready" && <p className="captcha-note" aria-live="polite">{phase === "failed" ? copy.failed : copy.loading}</p>}
    </div>
  );
}
