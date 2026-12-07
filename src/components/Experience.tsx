"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { sections } from "@/content/site";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Page behaviour without a render loop of its own: native scroll (no pins, no wheel interception),
 * scrollspy and progress, one-time section entrances, pausing of decorative loops off screen,
 * a light mode for low-power devices, magnetic buttons and the hero's cursor parallax.
 * Every listener is passive and every frame request is one-shot.
 */
export default function Experience() {
  // Low-power devices keep the entrances but drop the decorative loops.
  useEffect(() => {
    const { hardwareConcurrency, deviceMemory, connection } = navigator as Navigator & {
      deviceMemory?: number; connection?: { saveData?: boolean };
    };
    if (hardwareConcurrency <= 4 || (deviceMemory ?? 8) <= 4 || connection?.saveData) document.documentElement.dataset.lite = "";
  }, []);

  // Decorative loops run only in the section on screen (CSS pauses `.loop` elsewhere).
  useEffect(() => {
    const parts = [...document.querySelectorAll<HTMLElement>("main > section, footer.closing")];
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const element = entry.target as HTMLElement;
      if (entry.isIntersecting) element.dataset.visible = ""; else delete element.dataset.visible;
    }), { rootMargin: "10% 0px" });
    parts.forEach(part => observer.observe(part));
    return () => observer.disconnect();
  }, []);

  // Section entrances: each plays once, the first time its section comes into view.
  // Only armed when motion is allowed, so content is never left hidden.
  useEffect(() => {
    if (reducedMotion()) return;
    const root = document.documentElement;
    const parts = [...document.querySelectorAll<HTMLElement>("main > section:not(.hero), footer.closing, .connect")];
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      (entry.target as HTMLElement).dataset.inview = "";
      observer.unobserve(entry.target);
    }), { rootMargin: "0px 0px -18% 0px" });
    // Sections already on screen (a reload mid-page, a direct link) show at once.
    parts.forEach(section => {
      const { top, bottom } = section.getBoundingClientRect();
      if (top < innerHeight * 0.82 && bottom > 0) section.dataset.inview = "now";
      else observer.observe(section);
    });
    // Keyboard focus reveals its section at once, so focus never lands on content still hidden.
    const onFocus = (event: FocusEvent) => {
      const section = (event.target as HTMLElement).closest<HTMLElement>(".connect, main > section, footer.closing");
      if (section && section.dataset.inview === undefined) { section.dataset.inview = "now"; observer.unobserve(section); }
    };
    document.addEventListener("focusin", onFocus);
    root.dataset.reveal = "";
    return () => { observer.disconnect(); document.removeEventListener("focusin", onFocus); delete root.dataset.reveal; };
  }, []);

  // A hidden tab pauses every ambient loop (CSS reads data-hidden).
  useEffect(() => {
    const root = document.documentElement;
    const update = () => { if (document.hidden) root.dataset.hidden = ""; else delete root.dataset.hidden; };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Hero: the core leans a little toward the cursor and the layers behind it drift at their own
  // depth (data-depth is the factor; negative moves against the cursor). Frames run only while settling.
  useEffect(() => {
    const hero = document.getElementById("inicio");
    const tilt = hero?.querySelector<HTMLElement>("[data-tilt]");
    const layers = [...(hero?.querySelectorAll<HTMLElement>("[data-depth]") ?? [])];
    if (!hero || !tilt || reducedMotion() || !matchMedia("(pointer: fine)").matches) return;
    const target = { x: 0, y: 0 };
    const value = { x: 0, y: 0 };
    let frame = 0;
    const step = () => {
      value.x += (target.x - value.x) * 0.08;
      value.y += (target.y - value.y) * 0.08;
      tilt.style.transform = `rotateX(${(-value.y * 5).toFixed(2)}deg) rotateY(${(value.x * 7).toFixed(2)}deg)`;
      layers.forEach(layer => {
        const factor = Number(layer.dataset.depth) || 1;
        layer.style.transform = `translate3d(${(value.x * 14 * factor).toFixed(1)}px, ${(value.y * 10 * factor).toFixed(1)}px, 0)`;
      });
      frame = Math.abs(target.x - value.x) + Math.abs(target.y - value.y) > 0.002 ? requestAnimationFrame(step) : 0;
    };
    const move = (event: PointerEvent) => {
      const rect = hero.getBoundingClientRect();
      target.x = clamp((event.clientX - rect.left) / rect.width) * 2 - 1;
      target.y = clamp((event.clientY - rect.top) / rect.height) * 2 - 1;
      if (!frame) frame = requestAnimationFrame(step);
    };
    const leave = () => { target.x = 0; target.y = 0; if (!frame) frame = requestAnimationFrame(step); };
    hero.addEventListener("pointermove", move, { passive: true });
    hero.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      hero.removeEventListener("pointermove", move);
      hero.removeEventListener("pointerleave", leave);
      tilt.style.transform = "";
      layers.forEach(layer => { layer.style.transform = ""; });
    };
  }, []);

  // Scrollspy, header ground and progress, computed once per scroll frame.
  useEffect(() => {
    const header = document.getElementById("site-header")!;
    const progress = header.querySelector<HTMLElement>(".nav-progress");
    const parts = sections.map(section => document.getElementById(section.id)!);
    const links = [...header.querySelectorAll<HTMLElement>("[data-nav]")];
    let active = "";
    let frame = 0;

    const update = () => {
      frame = 0;
      const height = innerHeight;
      const rects = parts.map(part => part.getBoundingClientRect());
      const index = Math.max(0, rects.findLastIndex(rect => rect.top <= height * 0.4));
      const current = sections[index].id;
      if (current !== active) {
        active = current;
        links.forEach(link => link.dataset.nav === current
          ? link.setAttribute("aria-current", "true") : link.removeAttribute("aria-current"));
      }
      const headerLine = header.getBoundingClientRect().bottom - 30;
      const under = rects.findLastIndex(rect => rect.top <= headerLine);
      header.dataset.light = String(under >= 0 && "light" in sections[under]);
      const range = Math.max(1, document.documentElement.scrollHeight - height);
      if (progress) progress.style.transform = `scaleX(${clamp(scrollY / range)})`;
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    update();

    const media = gsap.matchMedia();
    media.add("(pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference)", () => {
      const cleanups = [...document.querySelectorAll<HTMLElement>("[data-magnetic]")].map(button => {
        const x = gsap.quickTo(button, "x", { duration: 0.3, ease: "power3.out" });
        const y = gsap.quickTo(button, "y", { duration: 0.3, ease: "power3.out" });
        const move = (event: PointerEvent) => {
          const rect = button.getBoundingClientRect();
          x((event.clientX - rect.left - rect.width / 2) * 0.12);
          y((event.clientY - rect.top - rect.height / 2) * 0.16);
        };
        const reset = () => { x(0); y(0); };
        button.addEventListener("pointermove", move);
        button.addEventListener("pointerleave", reset);
        return () => {
          button.removeEventListener("pointermove", move);
          button.removeEventListener("pointerleave", reset);
          gsap.set(button, { clearProps: "transform" });
        };
      });
      return () => cleanups.forEach(clean => clean());
    });

    return () => {
      media.revert();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, []);

  return null;
}
