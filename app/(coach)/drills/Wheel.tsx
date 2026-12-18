"use client";

// The drills motion wheel (DESIGN.md, Motion: a big moment). Eight slices,
// Prop and Opp in turn, each labelled in words as well as its team's colour,
// on a brass rim with a brass peg between each pair of slices.
//
// A spin pulls back a little, like a hand grabbing it, then turns fast and
// slows down for a long time, goes a touch past its stop and rocks back.
// The pointer at the top is a flapper: each peg that passes pushes it aside
// and it springs back, so it ticks fast at first and slower as the wheel
// slows. When the wheel stops, the other slices dim, a chalk line is drawn
// round the winning slice and its word grows a little.
//
// It always lands on the side the page chose; only the picture moves. Only
// transform moves, frame by frame, and nothing runs while the tab is hidden
// (a timer lands it anyway). With reduced motion it doesn't turn: it simply
// shows where it landed, with the winning slice marked.

import { useEffect, useRef, useState } from "react";
import type { Side } from "@/lib/positions";

const SEGMENTS = 8;
const STEP = 360 / SEGMENTS;
const R = 100;
const SLICE_R = 93;
const PEG_R = 97;

// The spin, in ms and degrees
const WIND_MS = 200;
const MAIN_MS = 3850;
const SETTLE_MS = 350;
const TOTAL_MS = WIND_MS + MAIN_MS + SETTLE_MS;
const WIND_DEG = 10;
const OVER_DEG = 2.2;
const TURNS = 4;

// The flapper: how far a peg pushes it, and its spring
const KICK_DEG = 26;
const CONTACT = 0.22; // the last part of each gap in which a peg touches it
const STIFF = 1000;
const DAMP = 30;

// Segment 0 starts at the top and runs clockwise. Even segments are Prop.
function sideOfSegment(i: number): Side {
  return i % 2 === 0 ? "prop" : "opp";
}

function point(angleDeg: number, radius: number): [number, number] {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [R + radius * Math.cos(a), R + radius * Math.sin(a)];
}

function slice(i: number, r: number): string {
  const [x1, y1] = point(i * STEP, r);
  const [x2, y2] = point((i + 1) * STEP, r);
  return `M ${R} ${R} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

// Where the wheel is, t ms into a spin from `from` to `to`
function angleAt(t: number, from: number, to: number): number {
  if (t <= 0) return from;
  if (t < WIND_MS) return from - WIND_DEG * easeInOutSine(t / WIND_MS);
  const start = from - WIND_DEG;
  const past = to + OVER_DEG;
  if (t < WIND_MS + MAIN_MS) return start + (past - start) * easeOutCubic((t - WIND_MS) / MAIN_MS);
  if (t < TOTAL_MS) return past + (to - past) * easeInOutSine((t - WIND_MS - MAIN_MS) / SETTLE_MS);
  return to;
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
  const [win, setWin] = useState<number | null>(null);
  const turnRef = useRef<SVGGElement>(null);
  const flapRef = useRef<SVGGElement>(null);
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
    const from = angleRef.current;
    const base = Math.ceil(from / 360) * 360;
    const reduce = prefersReducedMotion();
    const to = base + (reduce ? 0 : 360 * TURNS) + ((360 - centre) % 360);
    angleRef.current = to;

    const turn = turnRef.current;
    const flapEl = flapRef.current;
    const setTurn = (deg: number) => {
      if (turn) turn.style.transform = `rotate(${deg}deg)`;
    };
    const setFlap = (deg: number) => {
      if (flapEl) flapEl.style.transform = `rotate(${-deg}deg)`;
    };

    let raf = 0;
    const land = () => {
      if (landedFor.current === spinKey) return;
      landedFor.current = spinKey;
      setTurn(to);
      if (turn) turn.style.willChange = "";
      setWin(seg);
      onLandedRef.current();
    };

    if (reduce) {
      raf = requestAnimationFrame(() => {
        setTurn(to);
        setFlap(0);
        land();
      });
      return () => cancelAnimationFrame(raf);
    }

    let started = 0;
    let last = 0;
    let prevAngle = from;
    let flap = 0;
    let flapVel = 0;

    const frame = (now: number) => {
      if (!started) {
        started = now;
        last = now;
        setWin(null);
        if (turn) turn.style.willChange = "transform";
      }
      const t = now - started;
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;

      const angle = angleAt(t, from, to);
      setTurn(angle);

      // The flapper. A peg sits on every slice edge; it is at the pointer
      // whenever the angle is a whole number of steps.
      const moved = angle - prevAngle;
      const gap = Math.floor(angle / STEP) !== Math.floor(prevAngle / STEP);
      const phase = (((angle % STEP) + STEP) % STEP) / STEP;
      if (gap) {
        // A peg went past this frame: it flicks the flapper on its way. The
        // further the wheel has already gone past it, the further the
        // flapper has sprung back, so a slow phone still shows it flicking.
        const past = moved > 0 ? phase : 1 - phase;
        const kick = Math.sign(moved) * KICK_DEG * (0.95 - 0.6 * past);
        if (Math.abs(flap) < Math.abs(kick)) {
          flap = kick;
          flapVel = 0;
        }
      } else if (moved > 0 && phase > 1 - CONTACT) {
        // A peg is pushing it aside
        const push = ((phase - (1 - CONTACT)) / CONTACT) * KICK_DEG;
        if (push > flap) {
          flap = push;
          flapVel = 0;
        }
      }
      // It springs back, in small steps so it stays steady on a slow frame
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        flapVel += (-STIFF * flap - DAMP * flapVel) * h;
        flap += flapVel * h;
      }
      setFlap(flap);
      prevAngle = angle;

      if (t >= TOTAL_MS) land();
      // Keep going only until the flapper is still
      if (t < TOTAL_MS || Math.abs(flap) > 0.05 || Math.abs(flapVel) > 0.5) {
        raf = requestAnimationFrame(frame);
      } else {
        setFlap(0);
      }
    };
    raf = requestAnimationFrame(frame);
    // A hidden tab pauses the frames: land it anyway
    const timer = setTimeout(land, TOTAL_MS + 250);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [spinKey, side]);

  const landed = win !== null;

  return (
    <div className={`wheel ${landed ? "is-landed" : ""}`} aria-hidden="true">
      <svg viewBox="-8 -22 216 230" className="wheel-svg">
        <g ref={turnRef} className="wheel-turn">
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const s = sideOfSegment(i);
            const mid = i * STEP + STEP / 2;
            const [tx, ty] = point(mid, R * 0.64);
            return (
              <g key={i} className={`wheel-seg wheel-${s} ${win === i ? "is-win" : ""}`}>
                <path d={slice(i, SLICE_R)} />
                <g transform={`rotate(${mid} ${tx} ${ty})`}>
                  <text
                    className="wheel-word"
                    x={tx}
                    y={ty}
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {s === "prop" ? "Prop" : "Opp"}
                  </text>
                </g>
              </g>
            );
          })}
          <circle cx={R} cy={R} r={38} className="wheel-inner" />
          <circle cx={R} cy={R} r={97} className="wheel-rim" />
          <circle cx={R} cy={R} r={SLICE_R + 0.6} className="wheel-rim-edge" />
          {Array.from({ length: SEGMENTS }, (_, i) => {
            const [px, py] = point(i * STEP, PEG_R);
            return <circle key={i} cx={px} cy={py} r={3.2} className="wheel-peg" />;
          })}
          {win !== null && (
            <path key={`win-${spinKey}`} d={slice(win, SLICE_R - 4)} pathLength={1} className="wheel-ring" />
          )}
          <circle cx={R} cy={R} r={15} className="wheel-hub" />
          <circle cx={R} cy={R} r={4.5} className="wheel-pin" />
        </g>
        <g ref={flapRef} className="wheel-flap">
          <path d="M 92.5 -9 Q 92.5 3 100 15 Q 107.5 3 107.5 -9 Z" className="wheel-pointer" />
          <circle cx={R} cy={-9} r={6.5} className="wheel-pivot" />
        </g>
      </svg>
    </div>
  );
}
