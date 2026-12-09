import Link from "next/link";
import SignedInRedirect from "./SignedInRedirect";

// The landing page: /. PLAN.md section 5 item 5. Every line is Umair's, word
// for word, from WORDING.md. Plans and prices match /pricing. No pictures, no
// users, no quotes, no counts.

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-6">
      <SignedInRedirect />

      <header className="flex items-center justify-between gap-3">
        <p className="text-lg font-bold tracking-tight">Debrief</p>
        <nav className="flex gap-5 text-sm">
          <Link href="/pricing" className="link">
            Pricing
          </Link>
          <Link href="/privacy" className="link">
            Privacy
          </Link>
        </nav>
      </header>

      <section className="mt-10">
        <h1 className="text-2xl leading-snug font-bold tracking-tight sm:text-3xl">
          For World Schools debate coaches: upload a round, check Debrief&apos;s draft decision and
          feedback for every speaker, then download the PDF. Free for 2 rounds a month.
        </h1>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href="/signup" className="btn btn-primary">
            Sign up free
          </Link>
          <Link href="/signin" className="btn btn-secondary">
            Sign in
          </Link>
        </div>
      </section>

      <ol className="mt-10 flex flex-col gap-3">
        {[
          "Upload one recording for each of the 8 speeches.",
          "Debrief drafts the call, the clashes, content and strategy scores, and feedback for each speaker.",
          "Nothing is final until you approve it. Then download the PDF for your speakers.",
        ].map((line, i) => (
          <li key={i} className="card flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-semibold text-white"
            >
              {i + 1}
            </span>
            <span>{line}</span>
          </li>
        ))}
      </ol>

      <section className="mt-10">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card">
            <h2 className="flex items-baseline justify-between gap-3">
              <span className="text-lg font-semibold">Free</span>
              <span className="font-semibold">Rs 0</span>
            </h2>
            <p className="mt-1">2 rounds a month. No card needed.</p>
          </div>
          <div className="card">
            <h2 className="flex items-baseline justify-between gap-3">
              <span className="text-lg font-semibold">Coach</span>
              <span className="font-semibold">Rs 3,500 a month</span>
            </h2>
            <p className="mt-1">12 rounds a month. Rs 3,500 a month.</p>
          </div>
        </div>
        <p className="mt-4">
          Rounds come back on the 1st of each month. Upgrade is in test mode for now, so no payment
          is taken.
        </p>
        <p className="mt-2 text-sm text-neutral-600">
          Debrief scores content and strategy only. You add style on your own ballot.
        </p>
      </section>
    </main>
  );
}
