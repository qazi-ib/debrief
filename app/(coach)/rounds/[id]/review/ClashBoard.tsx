"use client";

// The clash board comes alive as you scroll (DESIGN.md: "Clash" and "The
// clash board"). Each clash (.cb-row) plays once, when it first comes up the
// screen:
//   0.0 s   Prop's paper slides in from the left, Opp's from the right
//   0.3 s   the result between them fades in
//   0.5 s   a chalk arrow is drawn from the middle towards the winner
//           (its length is the margin: close, clear, dominant)
//   0.8 s   a chalk ring closes round the winning paper. Done by 1.25 s.
// With reduced motion, each clash fades in (0.3 s) with everything in place.
// Without scripts, everything is simply there.
//
// The rows are written in ReviewScreen.tsx; this only moves them.

import gsap from "gsap";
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
      if (p.arrows.length) {
        tl.to(p.arrows, { strokeDashoffset: 0, duration: 0.35, ease: "power1.inOut" }, 0.5);
      }
      if (p.ring) {
        const from = ringFrom(p.ring);
        tl.to(p.ring, { clipPath: `circle(150% at ${from})`, duration: 0.45, ease: "power2.out", clearProps: "clipPath" }, 0.8);
      }
    };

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
