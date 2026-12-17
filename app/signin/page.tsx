"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { plainAuthError } from "@/lib/authErrors";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import Warning from "@/components/ui/Warning";

// Where a coach lands after signing in: the owner goes to /admin, everyone
// else to a new round. If is_owner() can't be asked, it's a new round.
async function homeFor(): Promise<"/admin" | "/new"> {
  try {
    const { data, error } = await supabase.rpc("is_owner");
    return !error && data === true ? "/admin" : "/new";
  } catch {
    return "/new";
  }
}

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Already signed in: go straight to a new round (the owner: to /admin).
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) router.replace(await homeFor());
    });
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setError(plainAuthError(error));
        setBusy(false);
        return;
      }
      router.replace(await homeFor());
    } catch (err) {
      setError(plainAuthError(err as { message?: string }));
      setBusy(false);
    }
  }

  return (
    <>
      <PublicMenu />
      <Board width="narrow">
        <h1 className="page-title">Sign in</h1>
        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
          <label className="label flex flex-col gap-2">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </label>
          <label className="label flex flex-col gap-2">
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </label>
          {error && (
            <Warning role="alert">
              <p>{error}</p>
            </Warning>
          )}
          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-8">
          New here?{" "}
          <Link href="/signup" className="link">
            Make an account
          </Link>
        </p>
      </Board>
    </>
  );
}
