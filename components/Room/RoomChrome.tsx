"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { CoachNav } from "@/components/Menu";
import RoomMenu from "./RoomMenu";

// The room's button and its top-right menu.
// Signed out (and before the check is done): "Click to upload your debate"
// goes to /signup, and the menu is Pricing, Sample debate, Sign in and
// Sign up free, as approved.
// Signed in (supabase.auth.getSession()): the button goes to /new, and the
// menu is the one on every coach page (CoachNav from components/Menu.tsx:
// the same links, Admin for the owner, Sign out, "Menu" on phones), placed
// where it sits on those pages. No small DEBRIEF: the big one is right there.
// The page builds the signed-out version first, so visitors never see a change.

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
  { href: "/signin", label: "Sign in" },
];

export default function RoomChrome() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (alive) setSignedIn(Boolean(data.session));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="room__chrome">
      <Link href={signedIn ? "/new" : "/signup"} className="room__cta">
        Click to upload your debate
      </Link>

      {signedIn ? (
        <div className="sitenav sitenav--coach room__coachnav">
          <CoachNav />
        </div>
      ) : (
        /* Wide screens: all four links. Phones: Menu and Sign up free. */
        <nav className="room__nav" aria-label="Main">
          <div className="room__links">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
          </div>
          <RoomMenu links={LINKS} />
          <Link href="/signup" className="room__out">
            Sign up free
          </Link>
        </nav>
      )}
    </div>
  );
}
