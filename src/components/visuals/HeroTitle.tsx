import type { CSSProperties } from "react";
import { getTranslations } from "next-intl/server";
import Words from "@/components/Words";

/**
 * The hero heading: a fixed half and a word that changes on its own.
 *
 * Assistive technology and search engines read one stable sentence (the visually hidden text);
 * the moving word is decorative (aria-hidden). All words share one grid cell, so the cell is as
 * wide as the longest word and the heading never reflows when the word changes. The rotation is
 * pure CSS: each letter rises out of a mask, holds, then leaves upward as the next word arrives.
 */
export default async function HeroTitle() {
  const t = await getTranslations("Hero");
  const rotating = t.raw("rotating") as string[];
  return <h1 id="hero-title" className="hero-title">
    <Words text={t("fixed")} />{" "}
    <span className="sr-only">{t("spoken")}</span>
    <span className="rotator" aria-hidden="true">
      {rotating.map((word, index) => <span className="rot-word" key={word} style={{ "--w": index } as CSSProperties}>
        {[...word].map((letter, position) => <span className="rot-letter" key={position} style={{ "--l": position } as CSSProperties}>{letter}</span>)}
      </span>)}
    </span>
  </h1>;
}
