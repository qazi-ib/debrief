"use client";

// The drills motion wheel (DESIGN.md, Motion: a big moment). Eight chalk
// segments, Prop and Opp in turn, each labelled in words as well as its
// team's colour. A spin turns it a few times and stops with the chosen side
// under the pointer at the top. Only transform moves.
//
// With reduced motion on it doesn't turn: it simply shows where it landed.
// If the tab is hidden mid-spin the browser may skip the end of the
// transition, so a timer lands it anyway.

import { useEffect, useRef, useState } from "react";
import type { Side } from "@/lib/positions";

const SEGMENTS = 8;
const STEP = 360 / SEGMENTS;
const SPIN_MS = 3600;
const R = 100;

// Segment 0 starts at the top and runs clockwise. Even segments are Prop.
function sideOfSegment(i: number): Side {
  return i % 2 === 0 ? "prop" : "opp";
}

function point(angleDeg: number, radius: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [R + radius * Math.cos(a), R + radius * Math.sin(a)];
}

function slice(i: number): string {
  const [x1, y1] = point(i * STEP, R - 4);
  const [x2, y2] = point((i + 1) * STEP, R - 4);
  return `M ${R} ${R} L ${x1} ${y1} A ${R - 4} ${R - 4} 0 0 1 ${x2} ${y2} Z`;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export default function Wheel({
  spinKey,
  side,
  onLanded,
}: {
  // Changes once per spin. 0 means it hasn't spun yet.
  spinKey: number;
  // Where this spin must land.
  side: Side | null;
  onLanded: () => void;
}) {
  const [angle, setAngle] = useState(0);
  const [moving, setMoving] = useState(false);
  const landedFor = useRef(0);
  const onLandedRef = useRef(onLanded);
  const angleRef = useRef(0);

  useEffect(() => {
    onLandedRef.current = onLanded;
  }, [onLanded]);

  useEffect(() => {
    if (!spinKey || !side) return;
    // Any segment of the right side, a little off its middle so it looks real.
    const choices = Array.from({ length: SEGMENTS }, (_, i) => i).filter(
      (i) => sideOfSegment(i) === side,
    );
    const seg = choices[Math.floor(Math.random() * choices.length)];
    const jitter = (Math.random() - 0.5) * STEP * 0.6;
    const centre = seg * STEP + STEP / 2 + jitter;
    const current = angleRef.current;
    const base = Math.ceil(current / 360) * 360;
    const reduce = prefersReducedMotion();
    const target = base + (reduce ? 0 : 360 * 5) + ((360 - centre) % 360);
    angleRef.current = target;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const land = () => {
      if (landedFor.current === spinKey) return;
      landedFor.current = spinKey;
      setMoving(false);
      onLandedRef.current();
    };
    // Set the angle on the next frame so the transition starts from the old one.
    const raf = requestAnimationFrame(() => {
      setMoving(!reduce);
      setAngle(target);
      timer = setTimeout(land, reduce ? 0 : SPIN_MS + 250);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [spinKey, side]);

  return (
    <div className="wheel" aria-hidden="true">
      <svg viewBox="-6 -14 212 220" className="wheel-svg">
        <g
          className={`wheel-turn ${moving ? "is-moving" : ""}`}
          style={{ transform: `rotate(${angle}deg)` }}
          onTransitionEnd={() => {
            if (moving && landedFor.current !== spinKey) {
              landedFor.current = spinKey;
              setMoving(false);
              onLandedRef.current();
            }
          }}
        >
          <circle cx={R} cy={R} r={R - 1} className="wheel-rim" />
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const s = sideOfSegment(i);
            const [tx, ty] = point(i * STEP + STEP / 2, R * 0.66);
            return (
              <g key={i} className={`wheel-seg wheel-${s}`}>
                <path d={slice(i)} />
                <text
                  x={tx}
                  y={ty}
                  transform={`rotate(${i * STEP + STEP / 2} ${tx} ${ty})`}
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {s === "prop" ? "Prop" : "Opp"}
                </text>
              </g>
            );
          })}
          <circle cx={R} cy={R} r={14} className="wheel-hub" />
        </g>
        <path d={`M ${R - 10} -12 L ${R + 10} -12 L ${R} 10 Z`} className="wheel-pointer" />
      </svg>
    </div>
  );
}
