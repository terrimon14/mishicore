"use client";

import Image from "next/image";
import { useRef, type ComponentProps } from "react";
import { brand, logo, sections, type SectionId } from "@/content/site";
import type { Dictionary } from "@/i18n/dictionary";
import Icon from "./Icon";
import LangSwitch from "./LangSwitch";

export type NavCopy = Dictionary["Nav"];
export type LangProps = ComponentProps<typeof LangSwitch>;

export function Brand({ href = "#inicio", label }: { href?: string; label?: string }) {
  return <a className="brand" href={href} aria-label={label}>
    <Image src={logo} width={30} height={30} alt="" unoptimized />
    <span>{brand}</span>
  </a>;
}

export function SectionLinks({ names, spy = false }: { names: Record<SectionId, string>; spy?: boolean }) {
  return sections.map(({ id }) => <a href={`#${id}`} data-nav={spy ? id : undefined} key={id}><span>{names[id]}</span></a>);
}

export default function Navigation({ copy, lang }: { copy: NavCopy; lang: LangProps }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  return <header className="header nav" id="site-header">
    <a className="skip" href="#contenido">{copy.skip}</a>
    <div className="nav-bar">
      <Brand />
      <nav aria-label={copy.navigation} className="nav-desktop"><SectionLinks names={copy.sections} spy /></nav>
      <LangSwitch {...lang} />
      <a className="button primary nav-cta" href="#contacto"><span>{copy.start}</span><Icon name="arrow-up-right" /></a>
      <button className="menu-open" type="button" aria-haspopup="dialog" aria-expanded="false" ref={opener}
        onClick={() => { dialog.current?.showModal(); opener.current?.setAttribute("aria-expanded", "true"); }}>
        <span>{copy.menu}</span><Icon name="menu" />
      </button>
      <span className="nav-progress" aria-hidden="true" />
    </div>
    <dialog className="menu-dialog" aria-label={copy.navigation} ref={dialog}
      onClose={() => { opener.current?.setAttribute("aria-expanded", "false"); opener.current?.focus(); }}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]")];
        const first = items[0];
        const last = items.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }}>
      <div className="menu-head"><Brand /><button className="menu-close" type="button" onClick={() => dialog.current?.close()}><span>{copy.close}</span><Icon name="close" /></button></div>
      <nav aria-label={copy.navigation} onClick={event => {
        if ((event.target as HTMLElement).closest("a")) dialog.current?.close();
      }}><SectionLinks names={copy.sections} /></nav>
      <a className="button primary menu-cta" href="#contacto" onClick={() => dialog.current?.close()}><span>{copy.start}</span><Icon name="arrow-up-right" /></a>
    </dialog>
  </header>;
}
