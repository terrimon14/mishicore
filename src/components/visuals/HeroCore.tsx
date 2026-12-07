import type { CSSProperties } from "react";
import Image from "next/image";
import { logo } from "@/content/site";

/** Circuit segments: they leave the dashed orbit and stop short of the frame, never crossing the mark. */
const circuits = [
  { d: "M103 414 L60 414 L60 528", end: [60, 528] },
  { d: "M497 186 L540 186 L540 72", end: [540, 72] },
  { d: "M86 222 L28 222", end: [28, 222] },
  { d: "M514 378 L572 378 L572 470", end: [572, 470] },
];

/**
 * Hero scene around the original logo. The logo is never transformed (it stays pixel-sharp):
 * only the orbits tilt toward the cursor and the localized light drifts behind it. SVG and CSS only.
 */
export default function HeroCore() {
  return <div className="hero-core" aria-hidden="true">
    <div className="core-light-wrap" data-depth><div className="core-light loop" /></div>
    <div className="core-orbits" data-tilt>
      <svg viewBox="0 0 600 600" className="core-svg">
        <g className="orbit-in">
          <circle className="ring-ticks" cx="300" cy="300" r="206" />
          <g className="spin loop" style={{ animationDuration: "90s" }}>
            <circle className="ring-dash" cx="300" cy="300" r="228" />
          </g>
          <g className="spin reverse loop" style={{ animationDuration: "34s" }}>
            <circle className="ring-arc" cx="300" cy="300" r="250" />
          </g>
          <g className="spin loop" style={{ animationDuration: "22s" }}>
            <circle className="satellite" cx="300" cy="50" r="4" />
          </g>
        </g>
        {circuits.map(({ d, end: [x, y] }, index) => <g key={d} className="circuit" style={{ "--i": index } as CSSProperties}>
          <path className="circuit-line" d={d} pathLength={1} />
          <path className="circuit-pulse loop" d={d} pathLength={1} />
          <rect className="circuit-end" x={x - 3} y={y - 3} width="6" height="6" />
        </g>)}
      </svg>
    </div>
    <Image className="core-logo" src={logo} width={1261} height={1247} alt="" unoptimized preload />
  </div>;
}
