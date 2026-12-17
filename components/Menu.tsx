"use client";

// The signed-in menu. Laptops: a top bar (DEBRIEF, the links, Sign out).
// Phones and narrow tablets: DEBRIEF and Sign out at the top, the links in a
// bar along the bottom of the screen. Menu words never wrap at any width.
//
// Admin shows only when supabase.rpc('is_owner') answers true.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { slideTypes } from "@/components/pageSlide";

// The one switch for Wania's two tabs. Turn it to true when Qazi says
// /news and /drills are live.
const NEWS_AND_DRILLS_LIVE = false;

type Item = { href: string; label: string };

const COACH_LINKS: Item[] = [
  { href: "/new", label: "New round" },
  { href: "/rounds", label: "Your rounds" },
  { href: "/coach", label: "Coach" },
  ...(NEWS_AND_DRILLS_LIVE
    ? [
        { href: "/news", label: "News" },
        { href: "/drills", label: "Drills" },
      ]
    : []),
];
const ADMIN_LINK: Item = { href: "/admin", label: "Admin" };

function isCurrent(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

function Links({ items, path }: { items: Item[]; path: string }) {
  // Where this page sits in the menu, so the next board slides in from the
  // side its link is on (components/pageSlide.ts)
  const here = items.findIndex((m) => isCurrent(path, m.href));
  return (
    <ul className="nav-list">
      {items.map((m, i) => (
        <li key={m.href}>
          <Link
            href={m.href}
            className="nav-link"
            aria-current={isCurrent(path, m.href) ? "page" : undefined}
            transitionTypes={slideTypes(here, i)}
          >
            {m.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Menu() {
  const router = useRouter();
  const path = usePathname() ?? "";
  const [owner, setOwner] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data: s } = await supabase.auth.getSession();
        if (!s.session) return;
        const { data, error } = await supabase.rpc("is_owner");
        if (alive) setOwner(!error && data === true);
      } catch {
        // Not the owner as far as the menu knows: no Admin link.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function signOut() {
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
    } finally {
      router.replace("/signin");
    }
  }

  const items = owner ? [...COACH_LINKS, ADMIN_LINK] : COACH_LINKS;

  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="topbar">
        <Link href="/" className="wordmark hairline" aria-label="Debrief, home">
          Debrief
        </Link>
        <nav className="nav-coach" aria-label="Main">
          <Links items={items} path={path} />
        </nav>
        <button type="button" onClick={signOut} disabled={signingOut} className="signout">
          Sign out
        </button>
      </header>
      <nav className="tabbar" aria-label="Main">
        <Links items={items} path={path} />
      </nav>
    </>
  );
}
