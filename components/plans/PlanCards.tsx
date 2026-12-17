"use client";

// The two plans, the same on the homepage and on /pricing.
//
//   Free:  an old paper debate ticket. White paper, a thin ink border inside,
//          the right edge torn along its perforation.
//   Coach: a private club membership card. School green, a fine brass border,
//          chalk-white words, a solid brass button. A little bigger and in front.
//
// The right half of each holds its number of rounds, huge, and under it that
// many tally marks. They are drawn one by one when the card lands.
//
// The landing (a drop with a little weight, a tiny turn, the shadow
// tightening) is land() below. On the homepage Story.tsx plays it from the
// scroll; on /pricing this file plays it once, when the cards come into view.
// With reduced motion, or without scripting, the cards simply lie in place
// with their marks drawn.

import Link from "next/link";
import { useEffect, useRef, type ElementType } from "react";
import { gsap } from "gsap";
import TiltCard from "@/components/fx/TiltCard";
import { PLANS, PLANS_NOTE } from "@/components/home/words";
import "./plans.css";

const MOTION = "(prefers-reduced-motion: no-preference)";

// ----- Tally marks: fours with a stroke through them, then the rest -----

const MARK_H = 30;
const MARK_GAP = 8;
const GROUP_GAP = 13;

// A fixed wobble per mark, so the server and the browser draw the same marks
const wobble = (n: number) => {
  const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return x - Math.floor(x) - 0.5; // -0.5 to 0.5
};

function tallyPaths(count: number) {
  const paths: { d: string; strike: boolean }[] = [];
  let x = 2;
  let k = 0;
  for (let left = count; left > 0; ) {
    const inGroup = Math.min(4, left);
    const x0 = x;
    for (let j = 0; j < inGroup; j++, k++) {
      const top = 2 + wobble(k) * 2;
      const lean = wobble(k + 40) * 2.2;
      const bow = wobble(k + 80) * 1.6;
      const bx = x + lean;
      paths.push({
        d: `M${x.toFixed(1)} ${top.toFixed(1)} Q${(x + lean / 2 + bow).toFixed(1)} ${(MARK_H / 2).toFixed(1)} ${bx.toFixed(1)} ${(MARK_H - 1 + wobble(k + 120)).toFixed(1)}`,
        strike: false,
      });
      x += MARK_GAP;
    }
    left -= inGroup;
    if (inGroup === 4 && left > 0) {
      // the fifth mark crosses the four
      k++;
      const y0 = MARK_H * 0.78 + wobble(k) * 2;
      const y1 = MARK_H * 0.22 + wobble(k + 7) * 2;
      paths.push({
        d: `M${(x0 - 4).toFixed(1)} ${y0.toFixed(1)} Q${(x0 + 13).toFixed(1)} ${((y0 + y1) / 2 + 1.5).toFixed(1)} ${(x - MARK_GAP + 5).toFixed(1)} ${y1.toFixed(1)}`,
        strike: true,
      });
      left -= 1;
      x += GROUP_GAP - MARK_GAP;
    }
  }
  return { paths, width: Math.ceil(x - MARK_GAP + 7) };
}

function Tally({ count }: { count: number }) {
  const { paths, width } = tallyPaths(count);
  return (
    <svg className="plan__tally" viewBox={`0 0 ${width} ${MARK_H}`} width={width} height={MARK_H} aria-hidden="true" focusable="false">
      {paths.map((p, i) => (
        <path key={i} d={p.d} pathLength={1} className={p.strike ? "plan__mark plan__mark--strike" : "plan__mark"} />
      ))}
    </svg>
  );
}

// ----- The landing, shared with Story.tsx -----

// Where each card comes to rest: a fraction of a degree, as if put down by hand
export const REST = [-0.6, 0.5];

/** One card dropping onto the desk. About 0.85 s long; Story.tsx scales it to the scroll. */
export function land(plan: HTMLElement, i: number, fromY: number | (() => number), fade = false) {
  const shade = plan.querySelector<HTMLElement>(".plan__shade");
  const rest = REST[i] ?? 0;
  const tl = gsap.timeline();
  tl.fromTo(plan, { y: fromY }, { y: 0, duration: 0.5, ease: "power3.in" }, 0)
    // a tiny turn as it comes down, finished just after it lands
    .fromTo(plan, { rotation: rest + (i ? 3 : -2.6) }, { rotation: rest, duration: 0.62, ease: "power2.inOut" }, 0)
    // the weight: it settles a few pixels and comes back
    .to(plan, { y: 3, duration: 0.08, ease: "power1.out" }, 0.5)
    .to(plan, { y: 0, duration: 0.24, ease: "power2.inOut" }, 0.58);
  if (shade) {
    // high above the desk the shadow is big, soft and faint; it tightens as the card comes down
    tl.fromTo(shade, { opacity: 0.18, scale: 1.1, y: 34 }, { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: "power3.in" }, 0);
  }
  if (fade) tl.fromTo(plan, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0);
  return tl;
}

/** The tally marks of one card, drawn one by one. */
export function tally(plan: HTMLElement) {
  const tl = gsap.timeline();
  plan.querySelectorAll<SVGPathElement>(".plan__mark").forEach((mark, k) => {
    const strike = mark.classList.contains("plan__mark--strike");
    const t = k * 0.1 + (strike ? 0.04 : 0);
    // hidden until its turn: an undrawn line's round end would show as a dot
    tl.fromTo(mark, { opacity: 0 }, { opacity: 1, duration: 0.01 }, t).fromTo(
      mark,
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: strike ? 0.2 : 0.13, ease: "power1.out" },
      t,
    );
  });
  return tl;
}

// ----- The cards -----

export default function PlanCards({
  heading = "h3",
  selfLand = false,
  className = "",
}: {
  heading?: ElementType;
  /** Play the landing once when the cards come into view (on /pricing). */
  selfLand?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const H = heading;

  useEffect(() => {
    const root = ref.current;
    if (!root || !selfLand) return;
    if (!window.matchMedia(MOTION).matches) {
      root.removeAttribute("data-land");
      return;
    }
    const tl = gsap.timeline({ paused: true, delay: 0.15 });
    root.querySelectorAll<HTMLElement>(".plan").forEach((plan, i) => {
      const t = i * 0.38;
      tl.add(land(plan, i, -46, true), t).add(tally(plan), t + 0.55);
    });
    tl.fromTo(root.querySelector(".plans__note"), { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.9);
    // the starting state is set, so the cards can be shown
    root.removeAttribute("data-land");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          tl.play();
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(root);
    return () => {
      io.disconnect();
      tl.progress(1).kill();
    };
  }, [selfLand]);

  return (
    <div ref={ref} className={`plans ${className}`} data-land={selfLand ? "wait" : undefined}>
      {PLANS.map((p, i) => {
        const coach = i === 1;
        return (
          <div key={p.name} className={`plan plan--${coach ? "coach" : "free"}`}>
            <span className="plan__shade" aria-hidden="true" />
            <TiltCard className="plan__tilt">
              <div className="plan__card">
                <div className="plan__text">
                  <H className="plan__name">{p.name}</H>
                  <p className="plan__price">
                    {p.price}
                    {p.per ? <span className="plan__per"> {p.per}</span> : null}
                  </p>
                </div>
                <p className="plan__rounds">{p.rounds}</p>
                <div className="plan__count" aria-hidden="true">
                  <span className="plan__num">{p.count}</span>
                  <Tally count={p.count} />
                </div>
                <Link href="/signup" className={`btn plan__btn ${coach ? "plan__btn--brass" : "btn-primary"}`}>
                  {p.button}
                </Link>
              </div>
            </TiltCard>
          </div>
        );
      })}
      <p className="plans__note">{PLANS_NOTE}</p>
    </div>
  );
}
