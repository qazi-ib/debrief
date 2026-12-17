"use client";

// The homepage's small top links, once the first screen has scrolled away:
// DEBRIEF on the left, "Sign up free" on the right, on the photo itself with
// no bar behind them. They hide while you scroll down and come back when you
// scroll up. On the first screen the room's own menu does this job, so they
// stay hidden there. Without scripting they never show.

import Link from "next/link";
import { useEffect, useRef } from "react";

// How far the page must move in one direction before the links react, so a
// shaky thumb doesn't make them flicker
const NUDGE = 6;

export default function HomeBar() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const bar = ref.current;
    const room = document.getElementById("room");
    if (!bar || !room) return;

    let lastY = window.scrollY;
    let shown = false;
    let frame = 0;

    const show = (on: boolean) => {
      if (on === shown) return;
      shown = on;
      bar.dataset.shown = on ? "true" : "false";
    };

    const check = () => {
      frame = 0;
      const y = window.scrollY;
      if (room.getBoundingClientRect().bottom > 0) {
        show(false);
        lastY = y;
        return;
      }
      if (Math.abs(y - lastY) < NUDGE) return;
      // Don't pull the links away from someone using them
      show(y < lastY || bar.contains(document.activeElement));
      lastY = y;
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <nav ref={ref} className="homebar" aria-label="Quick links" data-shown="false">
      <Link href="/" className="homebar__mark hairline" aria-label="Debrief, home">
        Debrief
      </Link>
      <Link href="/signup" className="homebar__out">
        Sign up free
      </Link>
    </nav>
  );
}
