"use client";

// The signed-in menu, like the homepage's: no bar, no background, no border.
// It floats over the page's photo. DEBRIEF on the left links home; the links
// sit on the right in the homepage's font, size and spacing, the current page
// underlined in chalk, then Sign out. Below 64rem, where the row would no longer
// fit on one line, only "Menu" shows, which opens the links in a dark panel.
// Menu words never wrap at any width.
//
// Admin shows only when supabase.rpc('is_owner') answers true.
//
// CoachNav is the links themselves (both rows, with Sign out). The homepage
// shows the same CoachNav to a signed-in coach (components/Room/RoomChrome),
// without the small DEBRIEF, so the two menus can't drift apart.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { slideTypes } from "@/components/pageSlide";
import MenuPanel from "@/components/MenuPanel";

// The one switch for Wania's two tabs. Turn it to true when Qazi says
// /news and /drills are live.
const NEWS_AND_DRILLS_LIVE = true;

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
  // Where this page sits in the menu, so the next page slides in from the
  // side its link is on (components/pageSlide.ts)
  const here = items.findIndex((m) => isCurrent(path, m.href));
  return items.map((m, i) => (
    <li key={m.href}>
      <Link
        href={m.href}
        className="nav-link"
        aria-current={isCurrent(path, m.href) ? "page" : undefined}
        transitionTypes={slideTypes(here, i)}
      >
        <span className="nav-word">{m.label}</span>
      </Link>
    </li>
  ));
}

/** The coach's links and Sign out: a row on wide screens, "Menu" on phones. */
export function CoachNav() {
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
  const signOutButton = (
    <li>
      <button type="button" onClick={signOut} disabled={signingOut} className="nav-link nav-signout">
        <span className="nav-word">Sign out</span>
      </button>
    </li>
  );

  return (
    <>
      <nav className="sitenav__row" aria-label="Main">
        <ul className="nav-list">
          <Links items={items} path={path} />
          {signOutButton}
        </ul>
      </nav>
      <nav className="sitenav__phone" aria-label="Main">
        <MenuPanel>
          <Links items={items} path={path} />
          {signOutButton}
        </MenuPanel>
      </nav>
    </>
  );
}

export default function Menu() {
  return (
    <>
      <a className="skip" href="#main">
        Skip to the page
      </a>
      <header className="sitenav sitenav--coach">
        <Link href="/" className="sitenav__mark hairline" aria-label="Debrief, home">
          Debrief
        </Link>
        <CoachNav />
      </header>
    </>
  );
}
