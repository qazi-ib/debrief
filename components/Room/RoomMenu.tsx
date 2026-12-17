"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

// The phone menu: "Menu" opens Pricing, Sample debate and Sign in.
// A <details> element, so it opens even before scripts load; the script only
// adds closing with Escape, a tap outside, or picking a link.
export default function RoomMenu({ links }: { links: { href: string; label: string }[] }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const close = () => {
      el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && el.open) {
        close();
        el.querySelector("summary")?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (el.open && !el.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return (
    <details ref={ref} className="room__menu">
      <summary>Menu</summary>
      <ul className="room__menu-list">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={() => {
                if (ref.current) ref.current.open = false;
              }}
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
