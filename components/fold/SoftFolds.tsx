"use client";

// Soft arrival and a soft open and close for the <details> rows inside it.
// Used only by News (app/news) and Pricing (app/pricing).
//
// 1. Arriving: the pieces named by `items` fade in and rise a little, one
//    after another. Those on screen when the page opens take turns (the
//    first 6 only); the rest arrive as they are scrolled to. Each piece gets
//    data-arrived and --arrive-delay, so a page can time its own touches to
//    it (News grows its bars just after each row lands).
// 2. Opening a row: its content fades down into place and its lines come in
//    one after another. Rows below glide down instead of jumping.
// 3. Closing a row: its content fades up and away first, then it folds, and
//    the rows below glide up.
//
// Only transform and opacity move, each piece under 400 ms. The rows stay
// real <details>: without scripts they open and close as before. With
// reduced motion nothing here moves and the rows simply open and close.

import { useEffect, useRef, type ReactNode } from "react";
import "./fold.css";

const EASE_OUT = "cubic-bezier(0.16, 1, 0.3, 1)";
const EASE_IN = "cubic-bezier(0.4, 0, 1, 1)";
const STEP_MS = 70;
const MAX_TURNS = 5;

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

// The content of a row: everything in it but its summary
function contentOf(details: HTMLDetailsElement): HTMLElement | null {
  return details.querySelector<HTMLElement>(":scope > :not(summary)");
}

// The lines of a row's content, outermost only (a list item, not the
// paragraph inside it)
function linesOf(body: HTMLElement): HTMLElement[] {
  const all = Array.from(body.querySelectorAll<HTMLElement>("h2, h3, p, li"));
  return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
}

export default function SoftFolds({
  children,
  className = "",
  items,
  firstDelay = 0,
  rise = 12,
}: {
  children: ReactNode;
  className?: string;
  /** The pieces that arrive one by one, as a selector inside this box. */
  items: string;
  /** Wait this long before the pieces already on screen start to arrive. */
  firstDelay?: number;
  /** How far each piece rises as it arrives, in px. */
  rise?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (prefersReducedMotion() || typeof root.animate !== "function") {
      root.removeAttribute("data-arrive");
      return;
    }
    root.dataset.soft = "on";

    // ----- 1. Arriving -----
    const waiting = new Map<Element, Animation>();
    const pieces = Array.from(root.querySelectorAll<HTMLElement>(items));
    for (const el of pieces) {
      const a = el.animate(
        [
          { opacity: 0, transform: `translateY(${rise}px)` },
          { opacity: 1, transform: "none" },
        ],
        { duration: 360, easing: EASE_OUT, fill: "backwards" },
      );
      a.pause();
      waiting.set(el, a);
    }
    // The pieces hold their starting look, so the box can be shown
    root.removeAttribute("data-arrive");

    const arrive = (el: Element, delay: number) => {
      const a = waiting.get(el);
      if (!a) return;
      waiting.delete(el);
      a.effect?.updateTiming({ delay });
      if (el instanceof HTMLElement) {
        el.style.setProperty("--arrive-delay", `${delay}ms`);
        el.dataset.arrived = "";
      }
      a.play();
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === "function") {
      let turn = 0;
      for (const el of pieces) {
        if (el.getBoundingClientRect().top < window.innerHeight) {
          arrive(el, firstDelay + Math.min(turn, MAX_TURNS) * STEP_MS);
          turn += 1;
        }
      }
      io = new IntersectionObserver(
        (entries) => {
          let i = 0;
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            arrive(e.target, Math.min(i, MAX_TURNS) * STEP_MS);
            io?.unobserve(e.target);
            i += 1;
          }
        },
        { rootMargin: "0px 0px -6% 0px" },
      );
      for (const el of waiting.keys()) io.observe(el);
    } else {
      pieces.forEach((el, i) => arrive(el, Math.min(i, MAX_TURNS) * STEP_MS));
    }

    // ----- 2 and 3. Opening and closing -----
    const glides = new WeakMap<Element, Animation>();

    // Everything after this row inside the box, near the screen
    const followersOf = (details: HTMLDetailsElement): HTMLElement[] => {
      const list: HTMLElement[] = [];
      let el: Element | null = details;
      while (el && el !== root) {
        for (let s = el.nextElementSibling; s; s = s.nextElementSibling) {
          if (s instanceof HTMLElement) list.push(s);
        }
        el = el.parentElement;
      }
      const reach = window.innerHeight * 2;
      return list.filter((s) => s.getBoundingClientRect().top < reach);
    };

    // Run the change, then let the rows below glide from where they were
    const withGlide = (details: HTMLDetailsElement, change: () => void) => {
      const after = followersOf(details);
      const before = after.map((el) => el.getBoundingClientRect().top);
      change();
      after.forEach((el, i) => {
        glides.get(el)?.cancel();
        const dy = before[i] - el.getBoundingClientRect().top;
        if (Math.abs(dy) < 1) return;
        glides.set(
          el,
          el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], {
            duration: 320,
            easing: EASE_OUT,
            composite: "add",
          }),
        );
      });
    };

    const open = (details: HTMLDetailsElement) => {
      withGlide(details, () => {
        details.open = true;
      });
      const body = contentOf(details);
      if (!body) return;
      body.animate(
        [
          { opacity: 0, transform: "translateY(-6px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 260, easing: EASE_OUT },
      );
      linesOf(body).forEach((line, i) => {
        line.animate(
          [
            { opacity: 0, transform: "translateY(6px)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 300, delay: Math.min(60 + i * 45, 330), easing: EASE_OUT, fill: "backwards" },
        );
      });
    };

    const close = (details: HTMLDetailsElement) => {
      const body = contentOf(details);
      details.dataset.folding = "out";
      details.classList.add("is-closing");
      let done = false;
      const fold = () => {
        if (done) return;
        done = true;
        withGlide(details, () => {
          details.open = false;
        });
        details.classList.remove("is-closing");
        delete details.dataset.folding;
        if (body) body.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      };
      if (!body) return fold();
      body.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      const out = body.animate(
        [
          { opacity: 1, transform: "none" },
          { opacity: 0, transform: "translateY(-4px)" },
        ],
        { duration: 180, easing: EASE_IN, fill: "forwards" },
      );
      out.finished.then(fold, fold);
      // A hidden tab may hold the animation back: fold anyway
      window.setTimeout(fold, 400);
    };

    const onClick = (e: MouseEvent) => {
      const summary = (e.target as Element | null)?.closest?.("summary");
      if (!summary || !root.contains(summary)) return;
      const details = summary.parentElement;
      if (!(details instanceof HTMLDetailsElement)) return;
      e.preventDefault();
      if (details.dataset.folding) return;
      if (details.open) close(details);
      else open(details);
    };
    root.addEventListener("click", onClick);

    return () => {
      root.removeEventListener("click", onClick);
      io?.disconnect();
      for (const a of waiting.values()) a.cancel();
      delete root.dataset.soft;
    };
  }, [items, firstDelay, rise]);

  return (
    <div ref={ref} className={`soft-fold ${className}`} data-arrive="wait">
      {children}
    </div>
  );
}
