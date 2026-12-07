"use client";

import { useState } from "react";
import {
  siTypescript, siReact, siNextdotjs, siNodedotjs, siPython, siFastapi,
  siFlutter, siKotlin, siSwift, siPostgresql, siRedis, siDocker,
  siKubernetes, siGooglecloud,
} from "simple-icons";
import { techIds, type TechId } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import Words from "@/components/Words";
import Architecture from "@/components/visuals/Architecture";

const icons: Record<string, string> = Object.fromEntries([
  siTypescript, siReact, siNextdotjs, siNodedotjs, siPython, siFastapi, siFlutter, siKotlin,
  siSwift, siPostgresql, siRedis, siDocker, siKubernetes, siGooglecloud,
].map(icon => [icon.title, icon.path]));

export type TechnologyCopy = Dictionary["Technology"];

/** The architecture figure, bottom to top. "Arquitectura" itself is the whole figure, not a layer. */
const stackIds: TechId[] = ["infraestructura", "datos", "backend", "integraciones", "automatizacion", "frontend"];

export default function Technology({ copy }: { copy: TechnologyCopy }) {
  const tech = techIds.map(id => ({ id, ...copy.items[id] }));
  const stack = stackIds.map(id => tech.find(domain => domain.id === id)!);
  const [selected, setSelected] = useState(1);
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered ?? selected;
  const activeId = tech[active].id === "arquitectura" ? "all" : tech[active].id;
  const byId = (id: string | null) => id === null ? null : tech.findIndex(domain => domain.id === id);
  const focusIndex = Math.max(0, stack.findIndex(layer => layer.id === tech[selected].id));

  return <section className="light surface technology" id="tecnologias" aria-labelledby="technology-title" tabIndex={-1}>
    <div className="frame wrap technology-grid">
      <header className="tech-head">
        <h2 id="technology-title" data-reveal="words"><Words text={copy.title} /></h2>
        <p>{copy.note}</p>
      </header>
      <div className="tech-visual">
        <Architecture layers={stack} active={activeId} focusIndex={focusIndex} copy={copy.figure}
          onHover={id => setHovered(byId(id))} onSelect={id => { setSelected(byId(id)!); setHovered(null); }} />
      </div>
      <div className="tech-domains" onPointerLeave={() => setHovered(null)}>
        {tech.map((domain, index) => {
          const current = index === active;
          return <div className="tech-domain" key={domain.id} data-current={current || undefined}>
            <button type="button" aria-expanded={current} aria-controls={`tech-${domain.id}`}
              onClick={() => setSelected(index)}
              onFocus={() => setHovered(index)}
              onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(index); }}>
              <span className="tech-dot" aria-hidden="true" />{domain.name}
            </button>
            <div className="tech-detail" id={`tech-${domain.id}`} hidden={!current}>
              <p>{domain.detail}</p>
              <ul>{domain.tools.map(tool => <li key={tool}>
                {icons[tool] && <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icons[tool]} /></svg>}{tool}
              </li>)}</ul>
            </div>
          </div>;
        })}
      </div>
    </div>
  </section>;
}
