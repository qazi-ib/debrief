"use client";

// /admin: the owner's page. PLAN.md section 5 item 7.
//
// On load it waits for the saved sign-in, then asks Supabase is_owner(). If
// the answer isn't true (signed out, any other coach, or the call fails) the
// page shows the site's normal "Page not found", the same one an unknown
// address shows. Nothing links here.

import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Board from "@/components/ui/Board";
import Loading from "@/components/ui/Loading";
import AdminView from "./AdminView";

type Gate = "checking" | "owner" | "no";

export default function AdminPage() {
  const [gate, setGate] = useState<Gate>("checking");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data: s } = await supabase.auth.getSession();
        if (!s.session) {
          if (alive) setGate("no");
          return;
        }
        const { data, error } = await supabase.rpc("is_owner");
        if (alive) setGate(!error && data === true ? "owner" : "no");
      } catch {
        if (alive) setGate("no");
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) setGate("no");
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  if (gate === "no") notFound();
  if (gate === "checking") {
    return (
      <Board>
        <Loading />
      </Board>
    );
  }
  return <AdminView />;
}
