"use client";

import { useState, type CSSProperties } from "react";
import { serviceIds, type ServiceId } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import Icon from "@/components/Icon";
import Words from "@/components/Words";

export type ServicesCopy = Dictionary["Services"];
type Art = ServicesCopy["art"];

/** Integrations: three of your applications talk through one API to three external services. */
const apiRows = [52, 107, 162];

/**
 * Illustrative composition of each service. Every word comes from the dictionary (labels of the
 * service, plus the shared `art` strings: the code sample, the API log, the release log are
 * illustrations, not a real client's history).
 */
function Composition({ id, labels, art }: { id: ServiceId; labels: readonly string[]; art: Art }) {
  switch (id) {
    case "software":
      return <div className="service-art" aria-hidden="true"><div className="art-window editor">
        <div className="art-bar"><i /><i /><i /><span>{labels[0]}</span></div><pre><code>
        {art.code.split("\n").map((line, index) => <span className={line.trimStart().startsWith("//") ? "code-comment" : ""} key={index}
          style={{ "--order": index, "--chars": Math.max(line.length, 1) } as CSSProperties}>
          <i>{index + 1}</i><span>{line || " "}</span>
        </span>)}
      </code></pre></div></div>;
    case "web":
      return <div className="service-art web-art" aria-hidden="true">
        <div className="art-window browser">
          <div className="art-bar"><i /><i /><i /><span className="url">{labels[0]}</span></div>
          <div className="page">
            <div className="page-nav"><b /><i /><i /><i /></div>
            <div className="page-hero"><strong>{labels[1]}</strong><em /><span className="page-cta" /></div>
            <div className="page-cards">{[0, 1, 2].map(index => <div key={index} style={{ "--order": index } as CSSProperties}><b /><i /><i /></div>)}</div>
          </div>
          <span className="sweep" />
        </div>
        <div className="art-window narrow">
          <div className="page"><div className="page-nav"><b /></div><div className="page-hero"><em /></div>
            <div className="page-cards">{[0, 1].map(index => <div key={index}><b /><i /></div>)}</div></div>
        </div>
        <ol className="layer-tags">{art.layers.map(layer => <li key={layer}>{layer}</li>)}</ol>
      </div>;
    case "mobile":
      return <div className="service-art phones" aria-hidden="true">
        <div className="phone back"><div className="phone-notch" /><strong>{labels[1]}</strong>
          <div className="phone-list">{[0, 1, 2, 3].map(index => <div key={index}><b /><i /><span /></div>)}</div><div className="phone-home" /></div>
        <div className="phone"><div className="phone-notch" />
          <strong>{labels[0]}</strong><div className="phone-viewport"><div className="phone-track loop">
            {labels.slice(1).map((label, index) => <div className="phone-screen" key={label}>
              <div className="phone-row"><b><Icon name={index ? "arrow-up-right" : "arrow-down"} size={14} /></b>{label}</div>
              <div className="phone-chart"><i /><i /><i /><i /><i /></div><div className="phone-lines"><i /><i /><i /></div>
            </div>)}
          </div></div><div className="phone-home" />
        </div>
      </div>;
    case "automation":
      return <div className="service-art flow-art" aria-hidden="true">
        <div className="pipeline">
          <div className="pipeline-track"><i className="loop" /><i className="loop" /></div>
          {labels.map((label, index) => <div className="pipeline-node" key={label}>
            <b><Icon name={(["arrow-down", "check", "arrow"] as const)[index]} size={22} /></b><span>{label}</span>
          </div>)}
        </div>
        <ol className="flow-log">{art.flow.map((line, index) =>
          <li key={line} className="loop" style={{ "--order": index } as CSSProperties}><i />{line}</li>)}</ol>
      </div>;
    case "saas":
      return <div className="service-art saas-art" aria-hidden="true">
        <div className="saas-core"><b /><strong>{labels[0]}</strong><span>{art.saas}</span></div>
        <div className="saas-links">{[0, 1, 2].map(index => <i key={index}><em className="loop" style={{ "--order": index } as CSSProperties} /></i>)}</div>
        <div className="saas-tenants">{labels.slice(1).map((label, index) =>
          <div className="tenant" key={label} style={{ "--order": index } as CSSProperties}>
            <div className="tenant-head"><b />{label}</div><i /><i /><span className="tenant-toggle" data-on={index !== 1 || undefined} />
          </div>)}</div>
      </div>;
    case "integrations":
      return <div className="service-art api-art" aria-hidden="true"><svg viewBox="0 0 360 214">
        {apiRows.map((y, index) => <g key={y} style={{ "--order": index } as CSSProperties}>
          <path className="api-edge" d={`M88 ${y} C118 ${y} 118 107 146 107`} pathLength={1} />
          <path className="api-pulse loop" d={`M88 ${y} C118 ${y} 118 107 146 107`} pathLength={1} />
          <path className="api-edge" d={`M214 107 C244 107 244 ${y} 272 ${y}`} pathLength={1} />
          <path className="api-pulse reply loop" d={`M214 107 C244 107 244 ${y} 272 ${y}`} pathLength={1} />
          <rect className="api-node" x="8" y={y - 15} width="80" height="30" rx="8" />
          <text className="api-text" x="48" y={y + 4} textAnchor="middle">{labels[index]}</text>
          <rect className="api-node ext" x="272" y={y - 15} width="80" height="30" rx="15" />
          <text className="api-text" x="312" y={y + 4} textAnchor="middle">{labels[index + 3]}</text>
        </g>)}
        <rect className="api-gate" x="146" y="77" width="68" height="60" rx="14" />
        <text className="api-brace" x="180" y="106" textAnchor="middle">{"{ }"}</text>
        <text className="api-text" x="180" y="125" textAnchor="middle">{art.api}</text>
      </svg>
        <ol className="api-log">{art.apiLog.map(([method, path, status], index) =>
          <li key={path} style={{ "--order": index } as CSSProperties}><b>{method}</b><span>{path}</span><em>{status}</em></li>)}</ol>
      </div>;
    case "design":
      return <div className="service-art ux-art" aria-hidden="true">
        <div className="art-window ux-canvas">
          <div className="art-bar"><i /><i /><i /><span>{labels[0]}</span></div>
          <div className="ux-board">
            <div className="ux-wire"><b /><i /><i /><span /></div>
            <span className="ux-step"><Icon name="arrow" size={16} /></span>
            <div className="ux-screen"><b /><strong>{art.uxScreen}</strong><i /><i /><span>{art.uxAction}</span></div>
            <svg className="ux-cursor" width="18" height="18" viewBox="0 0 24 24"><path d="M4 3l15 8-6.5 1.6L9.8 19z" /></svg>
          </div>
          <div className="ux-tokens"><i /><i /><i /><i /><i /><em>Aa</em><span>{art.uxDevices}</span></div>
        </div>
      </div>;
    case "maintenance":
      return <div className="service-art care-art" aria-hidden="true">
        <div className="art-window care-log">
          <div className="art-bar"><i /><i /><i /><span>{labels[0]}</span></div>
          <ol>{art.releases.map(([kind, version, text], index) =>
            <li key={version} style={{ "--order": index } as CSSProperties} data-new={index === 0 || undefined}><b>{version}</b><em>{kind}</em><span>{text}</span></li>)}</ol>
          <div className="care-checks">{art.checks.map(step =>
            <span key={step}><Icon name="check" size={14} />{step}</span>)}</div>
        </div>
      </div>;
  }
}

export default function Services({ copy }: { copy: ServicesCopy }) {
  const services = serviceIds.map(id => ({ id, ...copy.items[id] }));
  const [active, setActive] = useState(0);
  const select = (index: number) => setActive(index);

  return <section id="servicios" className="services surface" aria-labelledby="services-title" tabIndex={-1}>
    <div className="frame wrap services-grid">
      <header className="services-head">
        <h2 id="services-title" data-reveal="words"><Words text={copy.title} /></h2>
        <p>{copy.intro}</p>
      </header>
      <ul className="service-list">
        {services.map((service, index) => {
          const current = index === active;
          return <li key={service.id} data-current={current || undefined}>
            <button type="button" className="service-trigger" aria-expanded={current} aria-controls={`service-${service.id}`}
              onClick={() => select(index)}
              onPointerEnter={event => { if (event.pointerType === "mouse") select(index); }}>
              <span className="service-name">{service.name}</span>
              <span className="service-marker" aria-hidden="true"><Icon name="arrow" size={18} /></span>
            </button>
            <div className="service-detail" id={`service-${service.id}`} hidden={!current}>
              <p>{service.description}</p>
              <ul className="service-tags">{service.tags.map(tag => <li key={tag}>{tag}</li>)}</ul>
              <div className="service-inline-art"><Composition id={service.id} labels={service.labels} art={copy.art} /></div>
            </div>
          </li>;
        })}
      </ul>
      <div className="service-stage" aria-hidden="true">
        {services.map((service, index) => <div className="service-slide" key={service.id} data-current={index === active || undefined}>
          <Composition id={service.id} labels={service.labels} art={copy.art} />
        </div>)}
      </div>
    </div>
  </section>;
}
