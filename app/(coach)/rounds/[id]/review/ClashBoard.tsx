"use client";

// The clash board comes alive as you scroll (DESIGN.md: "Clash" and "The
// clash board"). Each clash (.cb-row) plays once, when it first comes up the
// screen:
//   0.0 s   Prop's paper slides in from the left, Opp's from the right
//   0.3 s   the result between them fades in
// The chalk follows the scroll instead of a clock: as the clash moves from
// the bottom of the screen to the middle, the arrow is drawn from the middle
// towards the winner (its length is the margin: close, clear, dominant), then
// the ring closes round the winning paper. Both are done when the clash's
// middle reaches the screen's middle; scrolling back up undraws them.
// With reduced motion, each clash fades in (0.3 s) with everything in place.
// Without scripts, everything is simply there.
//
// The rows are written in ReviewScreen.tsx; this only moves them.

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef, type ReactNode } from "react";

// Where the ring starts drawing: the paper's side nearest the middle. Set in
// review.css as --ring-from, so it follows the phone or laptop layout.
function ringFrom(ring: Element): string {
  return getComputedStyle(ring).getPropertyValue("--ring-from").trim() || "50% 50%";
}

export default function ClashBoard({ children, count }: { children: ReactNode; count: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rows = Array.from(root.querySelectorAll<HTMLElement>(".cb-row"));
    const played = new WeakSet<Element>();
    const timelines: gsap.core.Timeline[] = [];
    const scrubs: ScrollTrigger[] = [];
    if (!reduce) {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
    }

    const parts = (row: HTMLElement) => ({
      board: row.querySelector<HTMLElement>(".cb"),
      prop: row.querySelector<HTMLElement>(".cb-prop .cb-paper"),
      opp: row.querySelector<HTMLElement>(".cb-opp .cb-paper"),
      mid: row.querySelector<HTMLElement>(".cb-mid"),
      arrows: row.querySelectorAll<SVGPathElement>(".cb-arrow path"),
      ring: row.querySelector<SVGElement>(".cb-ring"),
    });

    // Before paint: each row waits in its starting place.
    for (const row of rows) {
      const p = parts(row);
      if (!p.board) continue;
      if (reduce) {
        gsap.set(p.board, { opacity: 0 });
        continue;
      }
      if (p.prop) gsap.set(p.prop, { x: -32, opacity: 0 });
      if (p.opp) gsap.set(p.opp, { x: 32, opacity: 0 });
      if (p.mid) gsap.set(p.mid, { opacity: 0 });
      if (p.arrows.length) gsap.set(p.arrows, { strokeDashoffset: 1 });
      if (p.ring) gsap.set(p.ring, { clipPath: `circle(0% at ${ringFrom(p.ring)})` });
    }

    const play = (row: HTMLElement) => {
      if (played.has(row)) return;
      played.add(row);
      const p = parts(row);
      if (!p.board) return;
      const tl = gsap.timeline();
      timelines.push(tl);
      if (reduce) {
        tl.to(p.board, { opacity: 1, duration: 0.3, ease: "none", clearProps: "opacity" });
        return;
      }
      const papers = [p.prop, p.opp].filter(Boolean);
      if (papers.length) {
        tl.to(papers, { x: 0, opacity: 1, duration: 0.5, ease: "expo.out", clearProps: "transform,opacity" }, 0);
      }
      if (p.mid) tl.to(p.mid, { opacity: 1, duration: 0.25, ease: "none", clearProps: "opacity" }, 0.3);
    };

    // The chalk, tied to the scroll. Progress 0 when the clash's middle is at
    // the bottom of the screen, 1 when it is at the screen's middle (or as far
    // as the page can scroll, for a clash near the end). The arrow takes the
    // first part, the ring the rest, with a small overlap.
    if (!reduce) {
      for (const row of rows) {
        const p = parts(row);
        if (!p.board || (!p.arrows.length && !p.ring)) continue;
        const chalk = gsap.timeline({ paused: true });
        if (p.arrows.length) {
          // The path's length is 1, so gsap must not round the offset to whole
          // pixels, or the arrow jumps from nothing to drawn.
          chalk.fromTo(p.arrows, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.5, ease: "none", autoRound: false }, 0.05);
        }
        if (p.ring) {
          const ring = p.ring;
          chalk.fromTo(
            ring,
            { clipPath: () => `circle(0% at ${ringFrom(ring)})` },
            { clipPath: () => `circle(150% at ${ringFrom(ring)})`, duration: 0.5, ease: "power1.in" },
            0.5,
          );
        }
        scrubs.push(
          ScrollTrigger.create({
            trigger: row,
            start: "clamp(center bottom)",
            end: "clamp(center center)",
            animation: chalk,
            scrub: true,
            invalidateOnRefresh: true,
          }),
        );
      }
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          play(e.target as HTMLElement);
        }
      },
      // A little before the row's top reaches the bottom 15% of the screen.
      { rootMargin: "0px 0px -15% 0px" },
    );
    rows.forEach((r) => io.observe(r));

    return () => {
      io.disconnect();
      timelines.forEach((t) => t.kill());
      scrubs.forEach((st) => {
        st.animation?.kill();
        st.kill();
      });
      for (const row of rows) {
        const p = parts(row);
        const all = [p.board, p.prop, p.opp, p.mid, p.ring].filter(Boolean);
        if (all.length) gsap.set(all, { clearProps: "transform,opacity,clipPath" });
        if (p.arrows.length) gsap.set(p.arrows, { clearProps: "strokeDashoffset" });
      }
    };
  }, [count]);

  return (
    <div ref={ref} className="cb-list">
      {children}
    </div>
  );
}
