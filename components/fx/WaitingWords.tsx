"use client";

// The waiting screen's full-screen stage (DESIGN.md, Motion, "The waiting
// screen"). Shown only while a round is really being written out or judged.
// The field of moving debate words fills the screen under the menu, edge to
// edge, with a soft dark edge. A dark fade rises from the bottom edge, and the
// plain status sits on it at the bottom, with "You can close this page…" under
// it and the Stop button.
//
// The field is decoration: it is hidden from screen readers and knows nothing
// about how far the round has got. The status and note are real text, read
// out by the round page's live region when they change.
//
// The field (TypeSlabField) loads after the page's text and fades in once its
// first picture is drawn. With reduced motion it is a still picture. Anyone
// can stop it with the button; the choice is remembered in this browser.

import "@fontsource/inter/latin-800.css";
import "./waiting.css";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const TypeSlabField = dynamic(() => import("./TypeSlabField"), { ssr: false });

// Qazi's list, in his order (the field shuffles them into mixes).
const WORDS = [
  "analysis",
  "rebuttal",
  "burdens",
  "weighing",
  "argument",
  "case",
  "framing",
  "clash",
  "mechanism",
  "impact",
  "principle",
  "POI",
  "stance",
  "trade-off",
  "tipping point",
  "deliberating",
  "judging",
  "reply",
];

// TODO: wording. Not in WORDING.md.
const STOP = "Stop the moving words";
const START = "Move the words again";

const STILL_KEY = "debrief:still-words";

function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const readReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function WaitingWords({ status, note }: { status: string; note: string }) {
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => true);
  const [stopped, setStopped] = useState(false);
  const [ready, setReady] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      // Read once after mount: the server can't know this browser's choice.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStopped(window.localStorage.getItem(STILL_KEY) === "1");
    } catch {
      // No localStorage: the field moves.
    }
  }, []);

  // The stage is as wide as the page (without its scroll bar) and runs from
  // under the menu to the bottom of the screen, or to the top of the phone's
  // bottom bar. Measured here because the menus' heights change with the
  // window.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const top = stage.getBoundingClientRect().top + window.scrollY;
      stage.style.setProperty("--waiting-top", `${Math.max(0, Math.round(top))}px`);
      stage.style.setProperty("--waiting-w", `${document.documentElement.clientWidth}px`);
      const bar = document.querySelector(".tabbar");
      const barH = bar && getComputedStyle(bar).display !== "none" ? bar.getBoundingClientRect().height : 0;
      stage.style.setProperty("--waiting-bar", `${Math.round(barH)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const toggle = useCallback(() => {
    setStopped((was) => {
      const next = !was;
      try {
        if (next) window.localStorage.setItem(STILL_KEY, "1");
        else window.localStorage.removeItem(STILL_KEY);
      } catch {
        // Remembered for this visit only.
      }
      return next;
    });
  }, []);

  const onReady = useCallback(() => setReady(true), []);

  return (
    <div ref={stageRef} className="waiting-stage">
      <div aria-hidden="true" className="waiting-field" data-ready={ready ? "true" : "false"}>
        <TypeSlabField words={WORDS} still={reduced || stopped} onReady={onReady} />
      </div>
      <div aria-hidden="true" className="waiting-vignette" />
      <div aria-hidden="true" className="waiting-fade" />

      <div className="waiting-caption">
        <p className="waiting-status">{status}</p>
        <p className="waiting-note">{note}</p>
        {!reduced && (
          // aria-live="off": the round's status sits in a live region, and only
          // the status should be read out when it changes, not this button.
          <div aria-live="off" className="waiting-stop">
            <button
              type="button"
              onClick={toggle}
              className="link min-h-[44px] text-[length:var(--lk-text-small)] text-fg-2"
            >
              {stopped ? START : STOP}
            </button>
          </div>
        )}
      </div>

      <svg aria-hidden="true" className="waiting-more" viewBox="0 0 20 20" fill="none">
        <path d="M4 7.5l6 6 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
