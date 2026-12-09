import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Pricing · Debrief",
};

export default function PricingPage() {
  return (
    <main className="mx-auto w-full max-w-xl p-4">
      <h1 className="mb-4 text-xl font-semibold">Pricing</h1>
      <p className="mb-6">
        Debrief drafts the decision and every speaker&apos;s feedback for a World
        Schools round. You check it, approve it and download the PDF.
      </p>

      <section className="mb-6 border p-4">
        <h2 className="mb-2 text-lg font-semibold">Free: Rs 0</h2>
        <ul className="mb-4 list-disc space-y-1 pl-5">
          <li>2 rounds a month</li>
          <li>No card needed</li>
        </ul>
        <Link href="/signup" className="inline-block border p-2">
          Sign up free
        </Link>
      </section>

      <section className="mb-6 border p-4">
        <h2 className="mb-2 text-lg font-semibold">Coach: Rs 3,500 a month</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>12 rounds a month</li>
          <li>
            Upgrade any time from Your rounds. Upgrade is in test mode for now,
            so no payment is taken.
          </li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Every round includes</h2>
        <ul className="mb-3 list-disc space-y-1 pl-5">
          <li>One audio file for each of the 8 speeches</li>
          <li>
            A draft call, the clashes, and content and strategy scores for every
            speech
          </li>
          <li>
            Feedback for each speaker: what worked, up to 3 fixes, and one thing
            for next round
          </li>
          <li>A PDF you download after you approve</li>
        </ul>
        <p>
          Debrief scores content and strategy only. You add style on your own
          ballot.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">How rounds are counted</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>A round counts when you press Judge.</li>
          <li>Trying again after a failure never counts twice.</li>
          <li>If a round fails and you cancel it, you get it back.</li>
          <li>A deleted round still counts.</li>
          <li>Rounds come back on the 1st of each month, Pakistan time.</li>
        </ul>
      </section>
    </main>
  );
}
