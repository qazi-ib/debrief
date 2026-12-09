"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { plainAuthError } from "@/lib/authErrors";

export default function SignInPage() {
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
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setError(plainAuthError(error));
        setBusy(false);
        return;
      }
      router.replace("/new");
    } catch (err) {
      setError(plainAuthError(err as { message?: string }));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 pt-6">
      <Link href="/" className="font-bold tracking-tight">
        Debrief
      </Link>
      <h1 className="mt-8 mb-4 text-2xl font-bold tracking-tight">Sign in</h1>
      <form onSubmit={onSubmit} className="card flex flex-col gap-4">
        <label className="flex flex-col gap-1 font-medium">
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
        <label className="flex flex-col gap-1 font-medium">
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
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="mt-4">
        New here? <Link href="/signup" className="link">Make an account</Link>
      </p>
    </main>
  );
}
