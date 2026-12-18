"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import RoomMenu from "./RoomMenu";

// The room's button and its top-right menu.
// Signed out (and before the check is done): "Click to upload your debate"
// goes to /signup, and the menu ends in Sign in and Sign up free.
// Signed in (supabase.auth.getSession()): the button goes to /new, and Sign
// in and Sign up free become Your rounds and New round.
// The page builds the signed-out version first, so visitors never see a change.

const OPEN = [
  { href: "/pricing", label: "Pricing" },
  { href: "/sample", label: "Sample debate" },
];
const SIGNED_OUT = {
  cta: "/signup",
  links: [...OPEN, { href: "/signin", label: "Sign in" }],
  out: { href: "/signup", label: "Sign up free" },
};
const SIGNED_IN = {
  cta: "/new",
  links: [...OPEN, { href: "/rounds", label: "Your rounds" }],
  out: { href: "/new", label: "New round" },
};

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

  const m = signedIn ? SIGNED_IN : SIGNED_OUT;

  return (
    <div className="room__chrome">
      <Link href={m.cta} className="room__cta">
        Click to upload your debate
      </Link>

      {/* Wide screens: all four links. Phones: Menu and the outlined link. */}
      <nav className="room__nav" aria-label="Main">
        <div className="room__links">
          {m.links.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </div>
        <RoomMenu links={m.links} />
        <Link href={m.out.href} className="room__out">
          {m.out.label}
        </Link>
      </nav>
    </div>
  );
}
