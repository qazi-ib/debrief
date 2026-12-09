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
    return <p className="p-4">Loading…</p>;
  }

  return (
    <>
      <nav className="flex flex-wrap items-center gap-4 border-b p-3">
        <Link href="/new" className="underline">
          New round
        </Link>
        <Link href="/rounds" className="underline">
          Your rounds
        </Link>
        <button type="button" onClick={signOut} className="ml-auto underline">
          Sign out
        </button>
      </nav>
      <main className="mx-auto w-full max-w-2xl p-4">{children}</main>
    </>
  );
}
