"use client";

// The homepage's small top links, once the first screen has scrolled away:
// DEBRIEF on the left, "Sign up free" on the right, on the photo itself with
// no bar behind them. They hide while you scroll down and come back when you
// scroll up. While the room's own menu is there they stay hidden: on the
// homepage that menu fades as the scroll starts, and these appear only after
// it has gone (or, with no motion, once the first screen has scrolled away).
// Without scripting they never show.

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
    const menu = room?.querySelector<HTMLElement>(".room__chrome");
    if (!bar || !room || !menu) return;
    // The room's menu has gone: faded out (hidden) or scrolled off the top
    const menuGone = () =>
      getComputedStyle(menu).visibility === "hidden" || room.getBoundingClientRect().bottom <= 0;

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
      if (!menuGone()) {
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
    // The menu fades a moment after the scroll (the page eases it), so when
    // it comes back, put these away at once
    const watch = new MutationObserver(() => {
      if (!menuGone()) show(false);
    });
    watch.observe(menu, { attributes: true, attributeFilter: ["style"] });
    return () => {
      watch.disconnect();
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
