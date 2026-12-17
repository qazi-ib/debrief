"use client";

// The menu on pages open to visitors (/pricing, /privacy, /sample, /signin,
// /signup). Laptops: DEBRIEF, then Pricing, Sample debate, Sign in and
// "Sign up free" in a thin outline. Phones: DEBRIEF and "Menu", which opens a
// dark panel with all four. The panel is a <details>, so it opens before
// scripts load; the script adds closing with Escape, a tap outside, a link,
// or leaving the page.

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";
import { slideTypes } from "@/components/pageSlide";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
  { href: "/signin", label: "Sign in" },
];
const SIGN_UP = { href: "/signup", label: "Sign up free" };
// Left to right, as on a laptop. The phone's panel lists them in the same order.
const ALL = [...LINKS, SIGN_UP];

export default function PublicMenu() {
  const path = usePathname() ?? "";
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

  const current = (href: string) => (path === href ? "page" : undefined);
  // The next board slides in from the side its link is on (components/pageSlide.ts)
  const here = ALL.findIndex((l) => l.href === path);
  const slide = (href: string) => slideTypes(here, ALL.findIndex((l) => l.href === href));
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="topbar">
        <Link href="/" className="wordmark hairline" aria-label="Debrief, home">
          Debrief
        </Link>
        <nav className="pubnav" aria-label="Main">
          <ul className="nav-list">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="nav-link"
                  aria-current={current(l.href)}
                  transitionTypes={slide(l.href)}
                >
                  {l.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href={SIGN_UP.href}
                className="nav-link nav-out"
                aria-current={current(SIGN_UP.href)}
                transitionTypes={slide(SIGN_UP.href)}
              >
                {SIGN_UP.label}
              </Link>
            </li>
          </ul>
          <details ref={ref} className="pubmenu">
            <summary>Menu</summary>
            <ul className="pubmenu-list">
              {ALL.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    onClick={close}
                    aria-current={current(l.href)}
                    transitionTypes={slide(l.href)}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </nav>
      </header>
    </>
  );
}
