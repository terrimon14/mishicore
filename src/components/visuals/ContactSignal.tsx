import type { CSSProperties } from "react";
import Image from "next/image";
import { logo } from "@/content/site";

const lines = [
  "M0 26 C120 26 160 88 236 88",
  "M0 88 L236 88",
  "M0 150 C120 150 160 88 236 88",
];

/** Contacto: three lines of energy converge on the sharp logo; one quiet orbit around it. */
export default function ContactSignal() {
  return <div className="contact-signal" aria-hidden="true">
    <svg viewBox="0 0 400 176" className="signal-svg">
      {lines.map((d, index) => <g key={d} style={{ "--i": index } as CSSProperties}>
        <path className="signal-line" d={d} pathLength={1} />
        <path className="signal-pulse loop" d={d} pathLength={1} />
      </g>)}
      <g className="spin loop" style={{ animationDuration: "40s", transformOrigin: "312px 88px" }}>
        <circle className="signal-ring" cx="312" cy="88" r="74" />
      </g>
    </svg>
    <div className="signal-mark">
      <Image src={logo} width={1261} height={1247} alt="" unoptimized />
    </div>
  </div>;
}
