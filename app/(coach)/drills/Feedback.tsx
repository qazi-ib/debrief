"use client";

// A drill's feedback, from the row's feedback JSON: the headline in chalk,
// then one straight paper on the felt board (long reading): what worked, two
// fixes (the problem, then "Try saying"), for rebuttals whether it hit the
// point, the stronger version and what to practise next. What we heard (the
// transcript) opens underneath.

import type { Drill } from "./data";
import { KIND_LABEL, SIDE_LABEL } from "./data";
import { karachiDateTime } from "@/lib/time";

const HIT_WORDS = {
  yes: "Yes, you answered it.",
  partly: "Partly.",
  no: "Not yet.",
};

export default function Feedback({ drill }: { drill: Drill }) {
  const fb = drill.feedback;
  const heard = fb?.heard || drill.transcript;

  return (
    <div className="drill-feedback">
      <p className="drill-meta">
        {KIND_LABEL[drill.kind]}
        {drill.side && (
          <>
            {" · "}
            <span className={`side-${drill.side} font-bold`}>
              {SIDE_LABEL[drill.side]}
            </span>
          </>
        )}
        {drill.createdAt && <> · {karachiDateTime(drill.createdAt)}</>}
      </p>
      {drill.motion && <p className="drill-motion-small">{drill.motion}</p>}

      {!fb ? (
        <p className="lead">
          The feedback came back empty. Spin another, or try this drill again later.
        </p>
      ) : (
        <>
          {fb.headline && (
            <h2 className="section-title drill-headline" tabIndex={-1} id="drill-headline">
              {fb.headline}
            </h2>
          )}

          <div className="felt">
            <article className="paper drill-paper">
              {fb.worked.length > 0 && (
                <section>
                  <h3 className="item-title">What worked</h3>
                  {fb.worked.length === 1 ? (
                    <p>{fb.worked[0]}</p>
                  ) : (
                    <ul>
                      {fb.worked.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {fb.fixes.length > 0 && (
                <section>
                  <h3 className="item-title">
                    {fb.fixes.length === 1 ? "One fix" : "Two fixes"}
                  </h3>
                  <ol className="drill-fixes">
                    {fb.fixes.map((f, i) => (
                      <li key={i}>
                        {f.problem && <p>{f.problem}</p>}
                        {f.trySaying && (
                          <p className="drill-try">
                            <span className="font-bold">Try saying: </span>
                            <q>{f.trySaying}</q>
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {drill.kind === "rebuttal" && fb.hitThePoint && (
                <section>
                  <h3 className="item-title">Did you hit the point?</h3>
                  {fb.hitThePoint.verdict && (
                    <p className="font-bold">{HIT_WORDS[fb.hitThePoint.verdict]}</p>
                  )}
                  {fb.hitThePoint.text && <p>{fb.hitThePoint.text}</p>}
                  {drill.argument && drill.side && (
                    <p className="hint">
                      {SIDE_LABEL[drill.side === "prop" ? "opp" : "prop"]}&apos;s argument was:{" "}
                      <q>{drill.argument}</q>
                    </p>
                  )}
                </section>
              )}

              {fb.stronger && (
                <section>
                  <h3 className="item-title">The stronger version</h3>
                  <p className="drill-stronger">{fb.stronger}</p>
                </section>
              )}

              {fb.practiseNext.length > 0 && (
                <section>
                  <h3 className="item-title">What to practise next</h3>
                  {fb.practiseNext.length === 1 ? (
                    <p>{fb.practiseNext[0]}</p>
                  ) : (
                    <ul>
                      {fb.practiseNext.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </article>
          </div>
        </>
      )}

      {heard && (
        <details className="disclose drill-heard">
          <summary>
            <span>What we heard</span>
            <svg
              className="disclose__mark"
              viewBox="0 0 24 24"
              width="24"
              height="24"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M6 9.5l6 6 6-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </summary>
          <div className="disclose__body">
            <p className="paper drill-transcript">{heard}</p>
          </div>
        </details>
      )}
    </div>
  );
}
