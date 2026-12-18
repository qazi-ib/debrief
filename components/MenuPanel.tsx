"use client";

// "Menu" on phones, as on the homepage: it opens a dark panel under itself
// with the page links, each 48 px tall. A <details>, so it opens even before
// the page's script loads; the script adds closing with Escape, a tap
// outside, picking a link, or leaving the page.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

export default function MenuPanel({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        el.open = false;
        el.querySelector("summary")?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  // Next keeps a page in the background after you leave it: close the panel
  // so it isn't still open when you come back.
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      if (el) el.open = false;
    };
  }, []);

  return (
    <details ref={ref} className="navpanel">
      <summary>Menu</summary>
      <ul
        className="navpanel__list"
        onClick={(e) => {
          if ((e.target as Element).closest("a, button") && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </ul>
    </details>
  );
}
