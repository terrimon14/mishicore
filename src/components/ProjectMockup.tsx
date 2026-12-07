import type { CSSProperties } from "react";
import Image from "next/image";
import type { Project } from "@/content/projects";
import type { Dictionary } from "@/i18n/dictionary";
import Icon from "./Icon";

/**
 * Live HTML interfaces for projects that do not have real screenshots yet.
 * Always labelled as a demonstration; the data is illustrative and marked as such.
 */
export type DemoCopy = Dictionary["Projects"]["demo"];

export default function ProjectMockup({ project, demo: stockDemo }: { project: Project; demo: DemoCopy }) {
  if (project.mockup !== "mishistock") return null;
  const mark = project.brand?.mark;
  return <div className="mockup" aria-hidden="true">
    <div className="mock-desktop">
      <div className="mock-bar"><i /><i /><i /><span>MishiStock · {stockDemo.kardex}</span><b>{stockDemo.label}</b></div>
      <div className="mock-app">
        <aside className="mock-side">
          <div className="mock-brand">{mark && <Image src={mark.src} width={22} height={22} alt="" unoptimized />}<span>MishiStock</span></div>
          {stockDemo.menu.map((item, index) => <span key={item} data-current={index === 2 || undefined}>{item}</span>)}
        </aside>
        <div className="mock-main">
          <div className="mock-product">
            <div><span>{stockDemo.sku}</span><strong>{stockDemo.product}</strong></div>
            <div><strong>{stockDemo.balance}</strong><span className="status">{stockDemo.alert}</span></div>
          </div>
          <table>
            <thead><tr>{stockDemo.columns.map(column => <th key={column}>{column}</th>)}</tr></thead>
            <tbody>{stockDemo.movements.map(([date, movement, quantity, balance], index) =>
              <tr key={date} style={{ "--row": index } as CSSProperties}><td>{date}</td><td>{movement}</td><td>{quantity}</td><td>{balance}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    </div>
    <div className="mock-phone">
      <div className="mock-notch" />
      <strong>{stockDemo.alert}</strong>
      <div className="mock-alert"><Icon name="arrow-down" size={14} /><div><span>{stockDemo.product}</span><b>{stockDemo.balance}</b></div></div>
      <div className="mock-bars"><i /><i /><i /><i /><i /></div>
      <div className="mock-lines"><i /><i /><i /></div>
    </div>
  </div>;
}
