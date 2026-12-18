"use client";

// The verdict on the review page, and its reveal (DESIGN.md: "Verdict" and
// "The verdict reveal").
//
// The verdict itself ("Proposition wins") is real text on the page from the
// first paint, so screen readers and slow phones never wait for the show.
//
// The reveal plays over it once per round, in this browser:
//   0.0 s  Prop's sheet slides in from the left, Opp's from the right
//   0.5 s  stillness: nothing moves
//   1.1 s  the losing sheet slides back out its own side
//   1.2 s  the winning sheet moves to the middle
//   1.5 s  the verdict is chalked on, word by word, then underlined
//   2.55 s the show fades and the page is there. Done by 2.9 s.
// A tap, a key, the mouse wheel or hiding the tab skips straight to the end.
// With reduced motion there is no show: the verdict fades in (0.3 s) instead.
// Without scripts nothing plays and the verdict is simply there.

import gsap from "gsap";
import { useLayoutEffect, useRef } from "react";
import TeamName from "@/components/ui/TeamName";
import type { Side } from "@/lib/judgeOutput";

const WORDS: Record<Side, string[]> = {
  prop: ["Proposition", "wins"],
  opp: ["Opposition", "wins"],
};

const SEEN_PREFIX = "debrief:verdict-seen:";

function seen(key: string): boolean {
  try {
    return window.localStorage.getItem(SEEN_PREFIX + key) === "1";
  } catch {
    // Storage blocked (private mode): treat as seen, so the show never loops.
    return true;
  }
}

function markSeen(key: string) {
  try {
    window.localStorage.setItem(SEEN_PREFIX + key, "1");
  } catch {
    // Nothing to do: the show simply may play again next time.
  }
}

// The chalk underline, drawn a little uneven, as on the homepage.
function Underline({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 600 24" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength={1} d="M6 15 C 120 9, 250 12, 360 10 S 540 13, 594 8" />
    </svg>
  );
}

export default function Verdict({
  side,
  propName,
  oppName,
  seenKey,
}: {
  side: Side;
  propName: string;
  oppName: string;
  // Which round this is, so the reveal plays once per round.
  seenKey: string;
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const showRef = useRef<HTMLDivElement>(null);
  const words = WORDS[side];

  useLayoutEffect(() => {
    const page = pageRef.current;
    const show = showRef.current;
    if (!page || !show || !seenKey || seen(seenKey)) return;
    // Marked a moment later, so React's dev double run doesn't eat the show.
    const mark = window.setTimeout(() => markSeen(seenKey), 0);
    if (document.hidden) {
      return () => window.clearTimeout(mark);
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const fade = gsap.fromTo(
        page,
        { opacity: 0 },
        { opacity: 1, duration: 0.3, ease: "none", clearProps: "opacity" },
      );
      return () => {
        window.clearTimeout(mark);
        fade.kill();
        gsap.set(page, { clearProps: "opacity" });
      };
    }

    show.hidden = false;
    const winner = side;
    const loser: Side = side === "prop" ? "opp" : "prop";
    const away = (s: Side) => (s === "prop" ? -130 : 130);
    let tl: gsap.core.Timeline | null = null;

    const ctx = gsap.context(() => {
      const sheet = (s: Side) => show.querySelector<HTMLElement>(`[data-sheet="${s}"]`);
      const win = sheet(winner);
      const lose = sheet(loser);
      tl = gsap.timeline({
        onComplete: () => {
          show.hidden = true;
        },
      });
      tl.fromTo(show, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "none" }, 0)
        // Both sheets come in from their own side.
        .fromTo(
          sheet("prop"),
          { xPercent: away("prop"), opacity: 0 },
          { xPercent: 0, opacity: 1, duration: 0.5, ease: "expo.out" },
          0,
        )
        .fromTo(
          sheet("opp"),
          { xPercent: away("opp"), opacity: 0 },
          { xPercent: 0, opacity: 1, duration: 0.5, ease: "expo.out" },
          0,
        )
        .fromTo(".reveal-v", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: "none" }, 0.2)
        // 0.5 s to 1.1 s: the stillness. Then the losing sheet goes.
        .to(lose, { xPercent: away(loser), opacity: 0, duration: 0.4, ease: "power2.in" }, 1.1)
        .to(".reveal-v", { opacity: 0, duration: 0.2, ease: "none" }, 1.1)
        // The winner moves to the middle of the screen.
        .to(
          win,
          {
            x: () => {
              if (!win) return 0;
              const r = win.getBoundingClientRect();
              return window.innerWidth / 2 - (r.left + r.width / 2);
            },
            duration: 0.5,
            ease: "power3.inOut",
          },
          1.2,
        )
        // The verdict, chalked on word by word, then underlined.
        .fromTo(
          ".reveal-word",
          { opacity: 0, clipPath: "inset(0 100% 0 0)" },
          { opacity: 1, clipPath: "inset(0 0% 0 0)", duration: 0.4, stagger: 0.35, ease: "power2.out" },
          1.5,
        )
        .fromTo(
          ".reveal-line path",
          { strokeDashoffset: 1 },
          { strokeDashoffset: 0, duration: 0.35, ease: "power1.inOut" },
          2.2,
        )
        // The page settles: the sheet and the words go first, then the slate,
        // so the two verdicts never show at once.
        .to(".reveal-stage", { opacity: 0, duration: 0.2, ease: "power1.in" }, 2.55)
        .to(show, { opacity: 0, duration: 0.2, ease: "power1.in" }, 2.7);
    }, show);

    const skip = () => {
      if (tl && tl.progress() < 1) tl.progress(1);
    };
    const onHide = () => {
      if (document.hidden) skip();
    };
    show.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);
    window.addEventListener("wheel", skip, { passive: true });
    document.addEventListener("visibilitychange", onHide);

    return () => {
      window.clearTimeout(mark);
      show.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("wheel", skip);
      document.removeEventListener("visibilitychange", onHide);
      ctx.revert();
      show.hidden = true;
    };
  }, [seenKey, side]);

  return (
    <>
      <div ref={pageRef} className={`verdict-on-page side-${side}`}>
        <p className="verdict-words hairline">{words.join(" ")}</p>
        <Underline className="verdict-line" />
      </div>

      {/* The show. Hidden until it plays, and never read aloud: the verdict
          above is the real one. */}
      <div ref={showRef} className="reveal" hidden aria-hidden="true">
        <div className="reveal-stage">
          <div className={`reveal-verdict side-${side}`}>
            <p className="verdict-words hairline">
              {words.map((w, i) => (
                <span key={w}>
                  <span className="reveal-word">{w}</span>
                  {i < words.length - 1 ? " " : null}
                </span>
              ))}
            </p>
            <Underline className="verdict-line reveal-line" />
          </div>
          <div className="reveal-sheets">
            <div className="card card-flat reveal-sheet reveal-sheet-prop" data-sheet="prop">
              <TeamName side="prop" name={propName} />
            </div>
            <p className="reveal-v">v</p>
            <div className="card card-flat reveal-sheet reveal-sheet-opp" data-sheet="opp">
              <TeamName side="opp" name={oppName} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
