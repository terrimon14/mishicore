/**
 * Amber Flow: the hero's living ground. Two layers, no canvas, no blur filters:
 *  - Amber Aurora: three soft radial lights that drift very slowly (transform only).
 *  - Amber Silk: ribbons of thin parallel waves. Each ribbon is one SVG, three periods wide,
 *    that slides left by exactly one period and repeats, so the loop has no seam. The SVG element
 *    itself is what moves, which keeps the motion on the compositor.
 * Gradients repeat with the same period as the waves, so the wrap point is invisible too.
 * The whole ground is masked to fade at its edges, so it never reads as a rectangle.
 */

const PERIOD = 800;
const WIDTH = PERIOD * 3;

/** A ribbon: `lines` parallel waves whose phase and height shift a little from one line to the next. */
function ribbon({ lines, base, amplitude, spread, twist, harmonic }: { lines: number; base: number; amplitude: number; spread: number; twist: number; harmonic: number }) {
  return Array.from({ length: lines }, (_, line) => {
    const phase = line * twist;
    const offset = (line - lines / 2) * spread;
    let d = "";
    for (let x = 0; x <= WIDTH; x += 16) {
      const t = (x / PERIOD) * Math.PI * 2;
      const y = base + offset + Math.sin(t + phase) * amplitude + Math.sin(t * harmonic + phase * 1.7) * amplitude * 0.28;
      d += `${x ? "L" : "M"}${x} ${y.toFixed(1)}`;
    }
    return { d, line };
  });
}

const silk = ribbon({ lines: 16, base: 300, amplitude: 92, spread: 5.2, twist: 0.11, harmonic: 2 });
const veil = ribbon({ lines: 7, base: 300, amplitude: 140, spread: 14, twist: -0.18, harmonic: 3 });

export default function AmberFlow() {
  return <div className="amber-flow" aria-hidden="true">
    <div className="flow-depth" data-depth="-0.6">
      <i className="aurora a1 loop" /><i className="aurora a2 loop" /><i className="aurora a3 loop" />
      <svg className="silk veil loop" viewBox={`0 0 ${WIDTH} 600`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="veil-ink" gradientUnits="userSpaceOnUse" x1="0" x2={PERIOD} y1="0" y2="0" spreadMethod="repeat">
            <stop offset="0" stopColor="#E7E7E7" stopOpacity=".08" />
            <stop offset=".5" stopColor="#E7E7E7" stopOpacity=".45" />
            <stop offset="1" stopColor="#E7E7E7" stopOpacity=".08" />
          </linearGradient>
        </defs>
        {veil.map(({ d, line }) => <path key={line} d={d} stroke="url(#veil-ink)" />)}
      </svg>
      <svg className="silk ribbon loop" viewBox={`0 0 ${WIDTH} 600`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="silk-ink" gradientUnits="userSpaceOnUse" x1="0" x2={PERIOD} y1="0" y2="0" spreadMethod="repeat">
            <stop offset="0" stopColor="#FFB547" stopOpacity=".25" />
            <stop offset=".5" stopColor="#FFB547" stopOpacity=".95" />
            <stop offset="1" stopColor="#FFB547" stopOpacity=".25" />
          </linearGradient>
        </defs>
        {silk.map(({ d, line }) => <path key={line} d={d} stroke="url(#silk-ink)" style={{ opacity: 0.25 + 0.75 * Math.sin((line / 15) * Math.PI) }} />)}
      </svg>
    </div>
  </div>;
}
