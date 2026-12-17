"use client";

// Every page in this folder needs a signed-in coach. It waits for
// supabase.auth.getSession() to finish before sending anyone to /signin, so a
// page refresh never signs a coach out.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Menu from "@/components/Menu";
import Board from "@/components/ui/Board";
import Loading from "@/components/ui/Loading";
import "./coach.css";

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

  if (!ready) {
    return (
      <Board>
        <Loading />
      </Board>
    );
  }

  return (
    <>
      <Menu />
      <Board>{children}</Board>
    </>
  );
}
