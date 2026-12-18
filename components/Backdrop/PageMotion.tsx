"use client";

// The two small movements every page but the homepage shares (DESIGN.md,
// Motion, "Every page"). Both work on whatever page is open, so the pages
// themselves don't change, and neither ever changes the page's own elements
// (React may still be setting them up when this runs).
//
// 1. The page's big heading appears with Text Emerge, the homepage's effect
//    (components/fx/TextEmerge.tsx): word by word from the middle, from 92%
//    size, a slow fade, no blur. Once each time a page opens, under a second.
//    A copy of its words plays in this component's own layer, exactly over
//    the heading, while the heading is see-through; then the copy goes. The
//    heading stays real text the whole time, and nothing is in the way of a
//    tap.
// 2. Cards and papers further down rise in gently as you scroll to them.
//
// With reduced motion, neither runs. Without scripting, everything is simply
// there. Pieces with their own movement (the verdict, the clash board, the
// plan cards, the waiting screen) are left alone. Both stop when the tab is
// hidden, as browser animations do.

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { gsap } from "gsap";

// What rises in, and what is left to its own movement
const RISE = ".paper, .card:not(.tag), .cork, .felt, .panel, .empty, .note-box, .page form";
const OWN_MOTION = ".cb-list, .reveal, .verdict-on-page, .plan, .plans, .pricing-plans, .waiting-stage";

// A heading that shows up later than this (a slow load) simply appears
const LATE_MS = 2500;

function emergeTitle(h1: HTMLElement, layer: HTMLElement): () => void {
  const text = h1.textContent?.trim() ?? "";
  // Only a plain line of words: a heading holding other pieces stays as it is
  if (!text || h1.children.length > 0) return () => {};

  const style = getComputedStyle(h1);
  const box = h1.getBoundingClientRect();
  const copy = document.createElement("div");
  copy.className = "title-emerge";
  Object.assign(copy.style, {
    left: `${box.left + window.scrollX}px`,
    top: `${box.top + window.scrollY}px`,
    width: `${box.width}px`,
    padding: style.padding,
    fontFamily: style.fontFamily,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    textAlign: style.textAlign,
    color: style.color,
    textShadow: style.textShadow,
  });
  text.split(/\s+/).forEach((word, i, all) => {
    const w = document.createElement("span");
    w.className = "emerge__word";
    w.textContent = word;
    copy.appendChild(w);
    if (i < all.length - 1) copy.appendChild(document.createTextNode(" "));
  });

  const root = document.documentElement;
  root.dataset.titleEmerging = "true";
  layer.appendChild(copy);
  const done = () => {
    copy.remove();
    delete root.dataset.titleEmerging;
  };
  const tl = gsap.timeline({ onComplete: done });
  tl.fromTo(
    copy.querySelectorAll(".emerge__word"),
    { opacity: 0, scale: 0.92 },
    { opacity: 1, scale: 1, duration: 0.7, ease: "power2.out", stagger: { each: 0.07, from: "center" } },
  );
  // Never longer than a second, however many words
  if (tl.duration() > 0.95) tl.timeScale(tl.duration() / 0.95);
  return () => {
    tl.kill();
    done();
  };
}

function rise(el: Element) {
  el.animate(
    [
      { opacity: 0, translate: "0 24px" },
      { opacity: 1, translate: "0 0" },
    ],
    { duration: 700, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}

export default function PageMotion() {
  const path = usePathname() ?? "/";
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (path === "/") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const started = performance.now();
    let stopTitle: (() => void) | undefined;
    let titleSeen = false;
    const seen = new WeakSet<Element>();

    // Rise in: only what is still below the screen when it arrives
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        rise(e.target);
        io.unobserve(e.target);
      }
    });

    // The page's <main> can be swapped out while it loads, so look it up
    // each time
    const scan = () => {
      const main = document.getElementById("main");
      if (!main) return;
      if (!titleSeen && layer.current) {
        const h1 = main.querySelector<HTMLElement>("h1");
        if (h1) {
          titleSeen = true;
          if (performance.now() - started < LATE_MS) stopTitle = emergeTitle(h1, layer.current);
        }
      }
      main.querySelectorAll(RISE).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        // The outermost piece moves, not the ones inside it
        if (el.parentElement?.closest(RISE) || el.closest(OWN_MOTION)) return;
        if (el.getBoundingClientRect().top < window.innerHeight) return;
        io.observe(el);
      });
    };

    scan();
    // Coach pages load their content after the page opens
    let frame = 0;
    const mo = new MutationObserver(() => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          scan();
        });
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io.disconnect();
      cancelAnimationFrame(frame);
      stopTitle?.();
    };
  }, [path]);

  return <div ref={layer} className="title-layer" aria-hidden="true" />;
}
