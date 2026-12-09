"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { plainAuthError } from "@/lib/authErrors";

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
    <main className="mx-auto w-full max-w-md px-4 pt-6">
      <Link href="/" className="font-bold tracking-tight">
        Debrief
      </Link>
      <h1 className="mt-8 mb-4 text-2xl font-bold tracking-tight">Make an account</h1>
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
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Making your account…" : "Make account"}
        </button>
      </form>
      <p className="mt-4">
        Already have an account? <Link href="/signin" className="link">Sign in</Link>
      </p>
    </main>
  );
}
