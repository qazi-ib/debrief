"use client";

// The waiting screen's window of moving debate words (DESIGN.md, Motion).
// Shown only while a round is really being written out or judged. It is
// decoration: the canvas is hidden from screen readers, and the plain status
// sentence (passed in as children) sits on a solid strip across its bottom
// edge, so it reads the same with or without the field.
//
// The field (TypeSlabField) loads after the page's text and fades in once its
// first picture is drawn. With reduced motion it is a still picture. Anyone
// can stop it with the button in the corner; the choice is remembered in this
// browser.

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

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

export default function WaitingWords({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(subscribeReduced, readReduced, () => true);
  const [stopped, setStopped] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      // Read once after mount: the server can't know this browser's choice.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStopped(window.localStorage.getItem(STILL_KEY) === "1");
    } catch {
      // No localStorage: the field moves.
    }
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
    <div className="relative isolate overflow-hidden rounded-[var(--lk-radius)] border border-[color-mix(in_srgb,var(--lk-brass)_70%,transparent)] bg-[var(--lk-board)]">
      <div
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:duration-300 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      >
        <TypeSlabField words={WORDS} still={reduced || stopped} onReady={onReady} />
      </div>

      {/* Room for the field above the status strip. */}
      <div className="h-[11rem] sm:h-[14rem]" />

      <div className="relative z-10 border-t border-[color-mix(in_srgb,var(--lk-brass)_70%,transparent)] bg-[var(--lk-board)] px-4 py-4 sm:px-6 sm:py-5">
        {children}
        {!reduced && (
          // aria-live="off": the round's status sits in a live region, and only
          // the status should be read out when it changes, not this button.
          <div aria-live="off" className="mt-2 flex justify-end">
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
    </div>
  );
}
