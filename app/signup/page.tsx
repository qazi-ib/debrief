"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { plainAuthError } from "@/lib/authErrors";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import Warning from "@/components/ui/Warning";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Already signed in: go straight to a new round.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/new");
    });
  }, [router]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (error) {
        setError(plainAuthError(error));
        setBusy(false);
        return;
      }
      // Confirm email is off, so sign-up signs the coach straight in.
      if (data.session) {
        router.replace("/new");
        return;
      }
      // TODO: wording. Only happens if Confirm email gets turned back on.
      setError("Your account is made, but you aren't signed in yet. Sign in to carry on.");
      setBusy(false);
    } catch (err) {
      setError(plainAuthError(err as { message?: string }));
      setBusy(false);
    }
  }

  return (
    <>
      <PublicMenu />
      <Board width="narrow">
        <h1 className="page-title">Make an account</h1>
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
            Password (at least 6 characters)
            <input
              type="password"
              autoComplete="new-password"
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
            {busy ? "Making your account…" : "Make account"}
          </button>
        </form>
        <p className="mt-8">
          Already have an account?{" "}
          <Link href="/signin" className="link">
            Sign in
          </Link>
        </p>
      </Board>
    </>
  );
}
