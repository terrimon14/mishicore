"use client";

import { useEffect, useState } from "react";
import { siWhatsapp } from "simple-icons";
import { showPending } from "@/content/contact";

const HINT_KEY = "mc-wa-hint";

export type WhatsAppFloatCopy = { hint: string; tip: string; tipPending: string; spoken: string };

/**
 * Global WhatsApp launcher, bottom right on every screen. `url` already carries the predefined
 * message of the current language (built on the server), or is null while no number is set.
 * On the first visit a short invitation unfolds beside it for a few seconds and then folds away
 * for good (remembered in localStorage). After that only the button stays, with a tooltip on
 * hover or keyboard focus. Nothing loops.
 */
export default function WhatsAppFloat({ url, copy }: { url: string | null; copy: WhatsAppFloatCopy }) {
  const [hint, setHint] = useState(false);

  useEffect(() => {
    let seen = true;
    try { seen = localStorage.getItem(HINT_KEY) === "1"; } catch { /* storage blocked: skip the invitation */ }
    if (seen) return;
    // Remembered only once it has really been shown.
    const show = setTimeout(() => { setHint(true); try { localStorage.setItem(HINT_KEY, "1"); } catch { /* ignore */ } }, 2400);
    const hide = setTimeout(() => setHint(false), 2400 + 6000);
    return () => { clearTimeout(show); clearTimeout(hide); };
  }, []);

  if (!url && !showPending) return null;
  const icon = <span className="wa-icon"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={siWhatsapp.path} /></svg></span>;
  const tip = url ? copy.tip : copy.tipPending;

  return <div className="wa-dock" data-hint={hint ? "" : undefined}>
    <p className="wa-hint" aria-hidden="true" onClick={() => setHint(false)}>{copy.hint}</p>
    {url
      ? <a className="wa-float" href={url} target="_blank" rel="noopener noreferrer" onFocus={() => setHint(false)}>
          {icon}<span className="wa-tip">{tip}<span className="sr-only">{copy.spoken}</span></span>
        </a>
      : <span className="wa-float" data-pending="" title={tip}>{icon}<span className="wa-tip">{tip}</span></span>}
  </div>;
}
