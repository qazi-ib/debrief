"use client";

// The menu on pages open to visitors (/pricing, /privacy, /sample, /signin,
// /signup, /news), like the homepage's: no bar, floating over the page's
// photo. Laptops: DEBRIEF on the left, then Pricing, Sample debate, Sign in
// and "Sign up free" in a thin outline on the right. Phones: DEBRIEF, "Menu"
// (which opens a dark panel with the other links) and "Sign up free".

import Link from "next/link";
import { usePathname } from "next/navigation";
import { slideTypes } from "@/components/pageSlide";
import MenuPanel from "@/components/MenuPanel";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
  { href: "/signin", label: "Sign in" },
];
const SIGN_UP = { href: "/signup", label: "Sign up free" };
// Left to right, as on a laptop.
const ALL = [...LINKS, SIGN_UP];

export default function PublicMenu() {
  const path = usePathname() ?? "";

  const current = (href: string) => (path === href ? "page" : undefined);
  // The next page slides in from the side its link is on (components/pageSlide.ts)
  const here = ALL.findIndex((l) => l.href === path);
  const slide = (href: string) => slideTypes(here, ALL.findIndex((l) => l.href === href));

  const links = LINKS.map((l) => (
    <li key={l.href}>
      <Link href={l.href} className="nav-link" aria-current={current(l.href)} transitionTypes={slide(l.href)}>
        <span className="nav-word">{l.label}</span>
      </Link>
    </li>
  ));
  const signUp = (
    <Link
      href={SIGN_UP.href}
      className="nav-out"
      aria-current={current(SIGN_UP.href)}
      transitionTypes={slide(SIGN_UP.href)}
    >
      {SIGN_UP.label}
    </Link>
  );

  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="sitenav sitenav--public">
        <Link href="/" className="sitenav__mark hairline" aria-label="Debrief, home">
          Debrief
        </Link>
        <nav className="sitenav__row" aria-label="Main">
          <ul className="nav-list">
            {links}
            <li>{signUp}</li>
          </ul>
        </nav>
        <nav className="sitenav__phone" aria-label="Main">
          <MenuPanel>{links}</MenuPanel>
          {signUp}
        </nav>
      </header>
    </>
  );
}
