"use client";

// On the landing page: a coach who is already signed in goes to Your rounds.
// Waits for supabase.auth.getSession(), the same as every signed-in page.

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function SignedInRedirect() {
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive && data.session) router.replace("/rounds");
    });
    return () => {
      alive = false;
    };
  }, [router]);

  return null;
}
