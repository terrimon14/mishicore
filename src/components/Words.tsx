import { Fragment, type CSSProperties } from "react";

/**
 * Splits a heading into words, each inside a clipping mask, so the line can rise into place.
 * The text stays one readable string for assistive technology (aria-label on the parent is not
 * needed: the words are real text separated by real spaces). `start` offsets the stagger index
 * when a heading is built from several parts.
 */
export default function Words({ text, start = 0 }: { text: string; start?: number }) {
  // The space sits outside the mask: trailing spaces inside an inline-block collapse.
  return text.split(" ").map((word, index) => <Fragment key={index}>
    {index > 0 && " "}<span className="word"><span style={{ "--i": start + index } as CSSProperties}>{word}</span></span>
  </Fragment>);
}

export const wordCount = (text: string) => text.split(" ").length;
