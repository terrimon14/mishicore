"use client";

import Link from "next/link";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent } from "react";
import type { Dictionary } from "@/i18n/dictionary";
import type { LocalizedProject } from "@/i18n/projects";
import { fill } from "@/i18n/fill";
import Icon from "@/components/Icon";
import ProjectMockup, { type DemoCopy } from "@/components/ProjectMockup";

export type RailCopy = Dictionary["Projects"]["rail"];

/** Constant drift speed, in pixels per second. */
const SPEED = 34;
type Reason = "hover" | "focus" | "select" | "drag" | "user" | "offscreen" | "hidden" | "nav";

/**
 * Infinite project rail. One Web Animation moves the rail by exactly one set of cards and repeats,
 * so the loop has no seam and runs on the compositor (no interval, no per-frame position writes).
 * It pauses on hover, keyboard focus, selection, drag, the pause button, off screen and in a hidden
 * tab, and resumes from where it stopped with a short ease-in of its speed.
 *
 * Honesty rule: the rail only loops when one set of cards is wider than the screen, so the same
 * project is never shown twice at once. With fewer cards it is a static row.
 * Reduced motion: it starts paused; arrows, drag and the play button still work.
 */
export default function Showcase({ projects, title, copy, demo }: {
  projects: LocalizedProject[];
  title: string;
  copy: RailCopy;
  demo: DemoCopy;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const animation = useRef<Animation | null>(null);
  const geometry = useRef({ set: 0, step: 0, duration: 1 });
  const reasons = useRef(new Set<Reason>());
  const ramp = useRef(0);
  const drag = useRef<{ x: number; time: number; moved: boolean; id: number } | null>(null);
  const [loop, setLoop] = useState(false);
  const [paused, setPaused] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const total = projects.length;

  /** Apply the current set of pause reasons to the animation. */
  const sync = useCallback(() => {
    const anim = animation.current;
    if (!anim) return;
    const stop = reasons.current.size > 0;
    setPaused(stop);
    cancelAnimationFrame(ramp.current);
    if (stop) { anim.pause(); return; }
    // Resume from the exact frame where it stopped, easing the speed in over ~600 ms.
    anim.playbackRate = 0.001;
    anim.play();
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      anim.playbackRate = Math.max(0.001, t * t * (3 - 2 * t));
      if (t < 1) ramp.current = requestAnimationFrame(tick);
    };
    ramp.current = requestAnimationFrame(tick);
  }, []);

  const hold = useCallback((reason: Reason, on: boolean) => {
    const set = reasons.current;
    if (on === set.has(reason)) return;
    if (on) set.add(reason); else set.delete(reason);
    sync();
  }, [sync]);

  /** Current position of the rail, in time units of the animation. */
  const timeOf = () => Number(animation.current?.currentTime ?? 0);
  const wrap = (time: number) => { const d = geometry.current.duration; return ((time % d) + d) % d; };

  /**
   * Move the rail by `cards` positions. The animation keeps running on the compositor:
   * each frame only retunes its playbackRate toward an eased target (as the resume ramp
   * does), instead of writing currentTime, which forced main-thread frames.
   */
  const tween = useRef<{ frame: number; target: number } | null>(null);
  const nudge = useCallback((cards: number) => {
    const anim = animation.current;
    if (!anim) return;
    const { step, set, duration } = geometry.current;
    const delta = (cards * step / set) * duration;
    const running = tween.current;
    if (running) cancelAnimationFrame(running.frame);
    // One lap ahead: the same picture, and reverse play never reaches time 0.
    const from = running ? running.target : timeOf() + duration;
    if (!running) anim.currentTime = from;
    const target = from + delta;
    hold("nav", true);
    const finish = () => {
      anim.playbackRate = 1;
      anim.currentTime = wrap(target);
      tween.current = null;
      hold("nav", false);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { finish(); return; }
    const origin = Number(anim.currentTime);
    const length = 560;
    const begin = performance.now();
    anim.playbackRate = 0.001;
    anim.play();
    const tick = (now: number) => {
      const t = Math.min(1, (now - begin) / length);
      if (t >= 1) { finish(); return; }
      const ahead = Math.min(1, t + 16.7 / length);
      const eased = 1 - Math.pow(1 - ahead, 3);
      const want = origin + (target - origin) * eased;
      anim.playbackRate = (want - Number(anim.currentTime)) / 16.7 || 0.001;
      tween.current = { frame: requestAnimationFrame(tick), target };
    };
    tween.current = { frame: requestAnimationFrame(tick), target };
  }, [hold]);

  // Measure, decide whether to loop, and (re)build the animation keeping its progress.
  useEffect(() => {
    const view = viewport.current, track = rail.current;
    if (!view || !track) return;
    const build = () => {
      const cards = [...track.querySelectorAll<HTMLElement>(".rail-card")];
      const first = cards[0];
      if (!first) return;
      // Cards share one width and gap, so one set spans exactly `total` steps.
      const step = (cards[1]?.offsetLeft ?? first.offsetLeft + first.offsetWidth) - first.offsetLeft;
      const set = step * total;
      const shouldLoop = total > 1 && set >= view.clientWidth;
      setLoop(shouldLoop);
      const progress = animation.current ? timeOf() / geometry.current.duration : 0;
      if (tween.current) { cancelAnimationFrame(tween.current.frame); tween.current = null; reasons.current.delete("nav"); }
      animation.current?.cancel();
      animation.current = null;
      if (!shouldLoop) return;
      const duration = (set / SPEED) * 1000;
      geometry.current = { set, step, duration };
      const anim = track.animate([{ transform: "translateX(0)" }, { transform: `translateX(${-set}px)` }], { duration, iterations: Infinity });
      anim.currentTime = progress * duration;
      animation.current = anim;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches && !reasons.current.has("user")) {
        reasons.current.add("user"); setUserPaused(true);
      }
      if (reasons.current.size) { anim.pause(); setPaused(true); } else setPaused(false);
    };
    build();
    const resize = new ResizeObserver(() => build());
    resize.observe(view);
    // Off screen and hidden tab: nothing moves where nobody can see it.
    const seen = new IntersectionObserver(([entry]) => hold("offscreen", !entry.isIntersecting));
    seen.observe(view);
    const visibility = () => hold("hidden", document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      resize.disconnect(); seen.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      cancelAnimationFrame(ramp.current);
      animation.current?.cancel(); animation.current = null;
    };
  }, [hold, total]);

  // A click outside the rail releases a selected project.
  useEffect(() => {
    if (selected === null) return;
    const release = (event: globalThis.PointerEvent) => {
      if (!viewport.current?.contains(event.target as Node)) { setSelected(null); hold("select", false); }
    };
    document.addEventListener("pointerdown", release);
    return () => document.removeEventListener("pointerdown", release);
  }, [selected, hold]);

  const toggleUser = () => {
    const next = !userPaused;
    setUserPaused(next);
    hold("user", next);
  };

  const select = (index: number) => {
    const next = selected === index ? null : index;
    setSelected(next);
    hold("select", next !== null);
    if (next !== null) setAnnounce(fill(copy.selected, { name: projects[index].name }));
  };

  // Drag (mouse, pen and touch): the rail follows the pointer, then resumes from there.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!loop || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag.current = { x: event.clientX, time: timeOf(), moved: false, id: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current, anim = animation.current;
    if (!state || !anim) return;
    const dx = event.clientX - state.x;
    if (!state.moved) {
      if (Math.abs(dx) < 6) return;
      state.moved = true;
      try { viewport.current?.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
      viewport.current?.setAttribute("data-dragging", "");
      hold("drag", true);
    }
    const { set, duration } = geometry.current;
    anim.currentTime = wrap(state.time - (dx / set) * duration);
  };
  const endDrag = () => {
    const state = drag.current;
    drag.current = null;
    if (!state?.moved) return;
    // The click that follows pointerup must still see the drag, so it does not select a card.
    const el = viewport.current;
    setTimeout(() => el?.removeAttribute("data-dragging"), 0);
    hold("drag", false);
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      nudge(event.key === "ArrowRight" ? 1 : -1);
      const card = (event.target as HTMLElement).closest<HTMLElement>(".rail-card");
      const index = card ? Number(card.dataset.index) : -1;
      if (index >= 0) {
        const next = (index + (event.key === "ArrowRight" ? 1 : -1) + total) % total;
        rail.current?.querySelector<HTMLElement>(`.rail-card[data-index="${next}"]:not([data-clone])`)?.focus({ preventScroll: true });
        setAnnounce(fill(copy.position, { name: projects[next].name, n: next + 1, total }));
      }
    }
    if (event.key === "Escape" && selected !== null) { setSelected(null); hold("select", false); }
  };

  // Keyboard focus on a card pauses the rail and brings that card fully into view.
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const card = event.target.closest<HTMLElement>(".rail-card");
    if (!card || !event.target.matches(":focus-visible")) return;
    hold("focus", true);
    const anim = animation.current, view = viewport.current;
    if (!anim || !view) return;
    const left = card.getBoundingClientRect().left - view.getBoundingClientRect().left;
    if (left >= 0 && left + card.offsetWidth <= view.clientWidth) return;
    const { set, duration } = geometry.current;
    anim.currentTime = wrap(timeOf() + (left / set) * duration);
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!viewport.current?.contains(event.relatedTarget as Node)) hold("focus", false);
  };

  const cards = loop ? [...projects, ...projects] : projects;

  return <div className="showcase" role="region" aria-roledescription={copy.carousel} aria-label={title} data-loop={loop || undefined}>
    <div className="rail-viewport" ref={viewport}
      onPointerEnter={event => { if (event.pointerType === "mouse") hold("hover", true); }}
      onPointerLeave={event => { if (event.pointerType === "mouse") hold("hover", false); }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
      onClickCapture={event => { if (viewport.current?.hasAttribute("data-dragging")) { event.preventDefault(); event.stopPropagation(); } }}
      onKeyDown={onKey} onFocus={onFocus} onBlur={onBlur}>
      <div className="rail" ref={rail}>
        {cards.map((project, position) => {
          const index = position % total;
          const clone = position >= total;
          return <Card key={`${project.id}-${position}`} project={project} index={index} total={total} clone={clone}
            selected={selected === index} onSelect={() => select(index)} copy={copy} demo={demo} />;
        })}
      </div>
    </div>

    <div className="rail-controls">
      {loop && <>
        <button type="button" className="round-button" onClick={() => nudge(-1)} aria-label={copy.previous}><Icon name="arrow" size={18} /></button>
        <button type="button" className="round-button play" onClick={toggleUser} aria-pressed={userPaused}
          aria-label={userPaused ? copy.resume : copy.pause}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">{userPaused
            ? <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
            : <path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" />}</svg>
        </button>
        <button type="button" className="round-button" onClick={() => nudge(1)} aria-label={copy.next}><Icon name="arrow" size={18} /></button>
        <p className="rail-state" aria-hidden="true"><i data-paused={paused || undefined} />{paused ? copy.paused : copy.moving}</p>
      </>}
      <p className="rail-note">{projects.filter(project => !project.placeholder).length === 1
        ? copy.note : null}</p>
    </div>
    <p className="sr-only" role="status" aria-live="polite">{announce}</p>
  </div>;
}

function Card({ project, index, total, clone, selected, onSelect, copy, demo }: {
  project: LocalizedProject; index: number; total: number; clone: boolean; selected: boolean; onSelect: () => void;
  copy: RailCopy; demo: DemoCopy;
}) {
  const media = project.placeholder
    ? <div className="card-media reserved"><span>{copy.reserved}</span><strong>{project.name}</strong></div>
    : <div className="card-media">
      {project.brand && <div className="card-brand"><Image src={project.brand.wordmark.src} width={project.brand.wordmark.width} height={project.brand.wordmark.height} alt={project.brand.wordmark.alt} unoptimized /></div>}
      {project.mockup ? <ProjectMockup project={project} demo={demo} />
        : project.cover && <Image src={project.cover.src} width={project.cover.width} height={project.cover.height} alt={project.cover.alt} />}
    </div>;

  return <article className="rail-card" data-index={index} data-clone={clone || undefined} data-selected={selected || undefined}
    data-placeholder={project.placeholder || undefined}
    aria-hidden={clone || undefined} inert={clone || undefined}
    tabIndex={clone ? -1 : 0} aria-roledescription={copy.card} aria-label={fill(copy.cardLabel, { n: index + 1, total, name: project.name })}
    onClick={event => { if (!(event.target as HTMLElement).closest("a")) onSelect(); }}
    onKeyDown={event => { if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) { event.preventDefault(); onSelect(); } }}>
    {media}
    <div className="card-info">
      <p className="card-meta"><span>{project.category}</span><span className="status">{project.statusLabel}</span></p>
      <h3>{project.name}</h3>
      <p className="card-summary">{project.summary}</p>
      {project.placeholder ? <p className="card-pending">{copy.pending}</p> : <>
        <ul className="card-tech" aria-label={copy.technologies}>
          {project.technologies.length ? project.technologies.map(name => <li key={name}>{name}</li>) : <li className="pending">{copy.techPending}</li>}
        </ul>
        <Link className="card-link" href={project.href} tabIndex={clone ? -1 : undefined}>
          <span>{copy.explore}</span><Icon name="arrow-up-right" />
        </Link>
      </>}
    </div>
  </article>;
}
