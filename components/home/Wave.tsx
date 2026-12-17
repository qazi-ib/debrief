import type { CSSProperties } from "react";
import { codeFor, sideOf } from "@/lib/positions";
import { WAVE_LABEL } from "./words";

// "Upload a debate.": one chalk-white sound wave, made of the 8 speeches end to
// end in speaking order. On scroll it splits: 1, 3, 5 and 8 go to Prop's side on
// the left, 2, 4, 6 and 7 to Opp's side on the right, each with its label.
// This markup is the split state, so it reads right with scripting off; the
// homepage script moves the pieces back into one line and plays the split.

const BARS = 11;

// Bar heights, 0 to 1. Fixed numbers, so the server and browser agree.
function bars(seg: number) {
  return Array.from({ length: BARS }, (_, i) => {
    const n = seg * BARS + i;
    const v = Math.abs(Math.sin(n * 1.71) * 0.62 + Math.sin(n * 0.43 + seg) * 0.38);
    // Each speech starts and ends a little quieter
    const edge = i === 0 || i === BARS - 1 ? 0.55 : 1;
    return Math.max(0.16, v * edge);
  });
}

const PROP = [1, 3, 5, 8];
const OPP = [2, 4, 6, 7];

export default function Wave() {
  return (
    <div className="wave">
      <span className="wave__shade" aria-hidden="true" />
      <p className="sr-only">{WAVE_LABEL}</p>
      <div className="wave__field" aria-hidden="true">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((pos) => {
          const side = sideOf(pos);
          const row = side === "prop" ? PROP.indexOf(pos) : OPP.indexOf(pos);
          return (
            <div
              key={pos}
              className={`wave__seg wave__seg--${side}`}
              data-order={pos - 1}
              style={{ "--row": row } as CSSProperties}
            >
              <span className="wave__barbox">
                <svg className="wave__bars" viewBox={`0 0 ${BARS * 10} 40`}>
                {bars(pos - 1).map((h, i) => {
                  const bh = Math.round(h * 36 * 10) / 10;
                  return <rect key={i} x={i * 10 + 3} y={(40 - bh) / 2} width={4} height={bh} rx={2} />;
                })}
                </svg>
              </span>
              <span className={`wave__label side-${side}`}>
                {pos} · {codeFor(pos)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
