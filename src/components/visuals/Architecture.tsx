"use client";

import { useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

/**
 * Interactive Software Architecture: an isometric exploded view of a product's layers, drawn in
 * SVG. Every layer is a black slab with its own glyph (windows, servers, endpoints, databases, a
 * flow, a rack). All layers plug into one vertical spine, the software architecture core, and their
 * exchanges travel along it as pulses. Hovering or focusing a layer lifts it and lights the connections it shares with
 * other layers; selecting it (click, tap, Enter or Space) keeps it active and shows what it does.
 * Arrow keys move between layers (one tab stop for the whole figure).
 */

export type Layer = { id: string; name: string; detail: string };

const COS = Math.cos(Math.PI / 6);
const L = 150;          // slab side, in plan units (glyphs are drawn on this grid)
const K = 0.75;         // plan-to-screen scale
const T = 10;           // slab thickness
const GAP = 88;         // vertical distance between layers: wide enough to read each layer's face
const OX = 330, OY = 494;

/** Isometric projection of a plan point (x, y) at height z. */
const iso = (x: number, y: number, z: number) => [OX + (x - y) * COS * K, OY + (x + y) * 0.5 * K - z] as const;
/** y of a layer's connection, at mid-thickness of its right-hand corner. */
const stub = (i: number) => iso(L, 0, i * GAP + T / 2)[1];
const EDGE = iso(L, 0, 0)[0];  // right-hand corner of every slab, where its connection leaves
const SPINE = EDGE + 30;       // x of the architecture core
const pts = (list: (readonly [number, number])[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
const quad = (z: number, x0: number, y0: number, x1: number, y1: number) =>
  pts([iso(x0, y0, z), iso(x1, y0, z), iso(x1, y1, z), iso(x0, y1, z)]);

/** A small box standing on the slab: returns its three visible faces. */
function box(x0: number, y0: number, w: number, d: number, z: number, h: number) {
  const x1 = x0 + w, y1 = y0 + d;
  return {
    top: quad(z + h, x0, y0, x1, y1),
    left: pts([iso(x0, y1, z), iso(x1, y1, z), iso(x1, y1, z + h), iso(x0, y1, z + h)]),
    right: pts([iso(x1, y0, z), iso(x1, y1, z), iso(x1, y1, z + h), iso(x1, y0, z + h)]),
  };
}
const Box = ({ b, lit }: { b: ReturnType<typeof box>; lit?: boolean }) =>
  <g className={lit ? "a-box lit" : "a-box"}>
    <polygon className="a-box-left" points={b.left} />
    <polygon className="a-box-right" points={b.right} />
    <polygon className="a-box-top" points={b.top} />
  </g>;

/** Layer glyphs, drawn on the slab's top face (z = top). */
const glyphs: Record<string, (z: number) => ReactNode> = {
  frontend: z => <>
    <polygon className="a-frame" points={quad(z + 1, 18, 22, 100, 128)} />
    <polygon className="a-fill" points={quad(z + 1, 18, 22, 100, 40)} />
    <polygon className="a-frame" points={quad(z + 1, 112, 62, 136, 112)} />
    {[52, 70, 88].map(y => <polyline key={y} className="a-line" points={pts([iso(28, y, z + 1), iso(88, y, z + 1)])} />)}
  </>,
  backend: z => <>{[0, 1, 2].map(i => <Box key={i} b={box(22 + i * 40, 46, 28, 58, z, 30 - i * 6)} lit={i === 1} />)}</>,
  // Integrations: two endpoints on the front edges and a gateway between them, with requests
  // and replies flowing both ways (kept to the front half, which the layer above never covers).
  integraciones: z => {
    const line = (a: readonly [number, number], b: readonly [number, number]) => pts([iso(a[0], a[1], z + 1), iso(b[0], b[1], z + 1)]);
    const lanes = [
      [[42, 112], [86, 100]], [[42, 124], [86, 112]],   // left endpoint <-> gateway
      [[100, 86], [112, 42]], [[112, 86], [124, 42]],   // gateway <-> right endpoint
    ] as const;
    return <>
      {lanes.map(([a, b], i) => <g key={i}>
        <polyline className="a-line" points={line(a, b)} />
        <polyline className={i % 2 ? "a-flow back loop" : "a-flow loop"} points={line(a, b)} />
      </g>)}
      <Box b={box(14, 100, 28, 34, z, 8)} />
      <Box b={box(100, 14, 34, 28, z, 8)} />
      <Box b={box(86, 86, 34, 34, z, 14)} lit />
    </>;
  },
  datos: z => <>{[[62, 100], [112, 74]].map(([x, y], i) => {
    const [cx, cy] = iso(x, y, z);
    return <g key={i} className="a-db">
      <path className="a-db-side" d={`M${cx - 20} ${cy} v-28 a20 11.5 0 0 0 40 0 v28 a20 11.5 0 0 1 -40 0z`} />
      {[0, 10, 20].map(dy => <path key={dy} className="a-db-ring" d={`M${cx - 20} ${cy - dy} a20 11.5 0 0 0 40 0`} />)}
      <ellipse className="a-db-top" cx={cx} cy={cy - 28} rx="20" ry="11.5" />
    </g>;
  })}</>,
  automatizacion: z => <>
    {[0, 1, 2].map(i => <polygon key={i} className={i === 1 ? "a-fill" : "a-frame"} points={quad(z + 1, 16 + i * 44, 58, 46 + i * 44, 92)} />)}
    {[0, 1].map(i => <polyline key={i} className="a-arrow" points={pts([iso(50 + i * 44, 75, z + 1), iso(58 + i * 44, 75, z + 1)])} />)}
    <polyline className="a-line" points={pts([iso(16, 112, z + 1), iso(134, 112, z + 1)])} />
  </>,
  infraestructura: z => <>{[0, 1, 2].flatMap(r => [0, 1, 2].map(c =>
    <Box key={`${r}${c}`} b={box(18 + c * 42, 18 + r * 42, 30, 30, z, 14 + ((r + c) % 3) * 6)} lit={r === 1 && c === 1} />))}</>,
};

/** Which layers talk to each other (by id). */
const relations: [string, string][] = [
  ["frontend", "backend"], ["backend", "datos"], ["integraciones", "backend"], ["automatizacion", "backend"], ["integraciones", "datos"], ["backend", "infraestructura"], ["automatizacion", "integraciones"],
];

export type ArchitectureCopy = { label: string; core: string; allTitle: string; allBody: string };

export default function Architecture({ layers, active, focusIndex, copy, onHover, onSelect }: {
  /** Bottom to top. */
  layers: readonly Layer[];
  /** Active layer id, or "all" when the whole architecture is being read. */
  active: string;
  focusIndex: number;
  copy: ArchitectureCopy;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const refs = useRef<(SVGGElement | null)[]>([]);
  const index = (id: string) => layers.findIndex(layer => layer.id === id);
  const related = (id: string) => active === "all" || active === id || relations.some(([a, b]) => (a === active && b === id) || (b === active && a === id));
  const activeIndex = index(active);
  const current = layers[activeIndex];

  const onKey = (event: KeyboardEvent, position: number) => {
    const moves: Record<string, number> = { ArrowUp: position + 1, ArrowRight: position + 1, ArrowDown: position - 1, ArrowLeft: position - 1, Home: 0, End: layers.length - 1 };
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(layers[position].id); return; }
    if (!(event.key in moves)) return;
    event.preventDefault();
    const next = (moves[event.key] + layers.length) % layers.length;
    refs.current[next]?.focus();
  };

  return <figure className="arch" data-mode={active === "all" ? "all" : "one"}>
    <svg className="arch-svg" viewBox="0 0 560 620" role="group" aria-label={copy.label}>
      <defs>
        <linearGradient id="arch-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#26282c" /><stop offset="1" stopColor="#141516" />
        </linearGradient>
      </defs>

      {/* The architecture core: one spine every layer plugs into; exchanges travel along it. */}
      <g className="arch-core">
        <path className="core-spine" d={`M${SPINE} ${stub(0)} V${stub(layers.length - 1)}`} />
        <text className="core-label" transform={`translate(${SPINE + 22} ${(stub(0) + stub(layers.length - 1)) / 2}) rotate(-90)`} textAnchor="middle">{copy.core}</text>
      </g>
      <g className="arch-links">
        {layers.map((layer, i) => <path key={layer.id} className="arch-stub" data-on={related(layer.id) || undefined} d={`M${EDGE} ${stub(i)} H${SPINE}`} />)}
        {relations.map(([a, b], lane) => {
          const d = `M${EDGE} ${stub(index(a))} H${SPINE} V${stub(index(b))} H${EDGE}`;
          const on = active === "all" || a === active || b === active;
          return <g key={`${a}-${b}`} data-on={on || undefined} style={{ "--k": lane } as CSSProperties}>
            <path className="arch-pulse loop" d={d} pathLength={1} />
          </g>;
        })}
        {layers.map((layer, i) => <circle key={layer.id} className="core-port" data-on={related(layer.id) || undefined} cx={SPINE} cy={stub(i)} r="3.4" />)}
      </g>

      {layers.map((layer, i) => {
        const z = i * GAP;
        const top = z + T;
        const isActive = layer.id === active;
        const label = iso(0, L, top);
        return <g key={layer.id} ref={element => { refs.current[i] = element; }}
          className="arch-layer" role="button" tabIndex={i === focusIndex ? 0 : -1}
          aria-pressed={isActive} aria-label={`${layer.name}: ${layer.detail}`}
          data-active={isActive || undefined} data-related={related(layer.id) || undefined}
          style={{ "--i": i, "--n": layers.length - 1 - i } as CSSProperties}
          onPointerEnter={event => { if (event.pointerType === "mouse") onHover(layer.id); }}
          onPointerLeave={event => { if (event.pointerType === "mouse") onHover(null); }}
          onFocus={() => onHover(layer.id)} onBlur={() => onHover(null)}
          onClick={() => onSelect(layer.id)} onKeyDown={event => onKey(event, i)}>
          <g className="arch-slab">
            <polygon className="slab-left" points={pts([iso(0, L, z), iso(L, L, z), iso(L, L, top), iso(0, L, top)])} />
            <polygon className="slab-right" points={pts([iso(L, 0, z), iso(L, L, z), iso(L, L, top), iso(L, 0, top)])} />
            <polygon className="slab-top" points={quad(top, 0, 0, L, L)} />
            <polyline className="slab-edge" points={pts([iso(0, L, top), iso(L, L, top), iso(L, 0, top)])} />
            {glyphs[layer.id]?.(top)}
            <circle className="slab-led loop" cx={iso(L, L * 0.72, z + T / 2)[0]} cy={iso(L, L * 0.72, z + T / 2)[1]} r="2.2" />
          </g>
          <g className="arch-label">
            <line x1={label[0] - 8} y1={label[1]} x2={label[0] - 36} y2={label[1]} />
            <text x={label[0] - 44} y={label[1] + 5} textAnchor="end">{layer.name}</text>
          </g>
        </g>;
      })}
    </svg>
    <figcaption className="arch-caption" aria-live="polite">
      {current ? <><strong>{current.name}</strong><span>{current.detail}</span></>
        : <><strong>{copy.allTitle}</strong><span>{copy.allBody}</span></>}
    </figcaption>
  </figure>;
}
