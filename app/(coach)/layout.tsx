"use client";

// Every page in this folder needs a signed-in coach. It waits for
// supabase.auth.getSession() to finish before sending anyone to /signin, so a
// page refresh never signs a coach out.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function CoachLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) setReady(true);
      else router.replace("/signin");
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) router.replace("/signin");
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/signin");
  }

  if (!ready) {
    return <p className="mx-auto w-full max-w-2xl p-4 text-neutral-600">Loading…</p>;
  }

  return (
    <>
      <header className="border-b border-neutral-200 bg-white">
        <nav className="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
          <span className="text-base font-bold tracking-tight">Debrief</span>
          <Link href="/rounds" className="link">
            Your rounds
          </Link>
          <Link href="/new" className="link">
            New round
          </Link>
          <button type="button" onClick={signOut} className="link ml-auto text-neutral-700">
            Sign out
          </button>
        </nav>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-2xl px-4 pt-6">{children}</main>
    </>
  );
}
