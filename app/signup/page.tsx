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
    <main className="mx-auto w-full max-w-md p-4">
      <h1 className="mb-4 text-xl font-semibold">Make an account</h1>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          Email
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="border p-2"
          />
        </label>
        <label className="flex flex-col gap-1">
          Password (at least 6 characters)
          <input
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="border p-2"
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="border p-2 disabled:opacity-50">
          {busy ? "Making your account…" : "Make account"}
        </button>
      </form>
      <p className="mt-4">
        Already have an account? <Link href="/signin" className="underline">Sign in</Link>
      </p>
    </main>
  );
}
