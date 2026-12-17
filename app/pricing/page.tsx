import type { Metadata } from "next";
import Link from "next/link";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";

export const metadata: Metadata = {
  title: "Pricing · Debrief",
};

export default function PricingPage() {
  return (
    <>
      <PublicMenu />
      <Board>
        <h1 className="page-title">Pricing</h1>
        <p className="lead mt-4">
          Debrief drafts the decision and every speaker&apos;s feedback for a World
          Schools round. You check it, approve it and download the PDF.
        </p>

        <div className="cork mt-10">
          <div className="grid gap-6 md:grid-cols-2">
            <section className="card flex flex-col items-start gap-4 pt-10">
              <h2 className="item-title">
                Free: <span className="whitespace-nowrap">Rs 0</span>
              </h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>2 rounds a month</li>
                <li>No card needed</li>
              </ul>
              <Link href="/signup" className="btn btn-primary mt-auto">
                Sign up free
              </Link>
            </section>

            <section className="card flex flex-col items-start gap-4 pt-10">
              <h2 className="item-title">
                Coach: <span className="whitespace-nowrap">Rs 3,500 a month</span>
              </h2>
              <ul className="list-disc space-y-1 pl-5">
                <li>12 rounds a month</li>
                <li>
                  Upgrade any time from Your rounds. Upgrade is in test mode for now,
                  so no payment is taken.
                </li>
              </ul>
            </section>
          </div>
        </div>

        <div className="mt-16 grid gap-12 lg:grid-cols-2">
          <section>
            <h2 className="section-title">Every round includes</h2>
            <ul className="mt-5 list-disc space-y-2 pl-6">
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
            <p className="mt-5 text-fg-2">
              Debrief scores content and strategy only. You add style on your own
              ballot.
            </p>
          </section>

          <section>
            <h2 className="section-title">How rounds are counted</h2>
            <ul className="mt-5 list-disc space-y-2 pl-6">
              <li>A round counts when you press Judge.</li>
              <li>Trying again after a failure never counts twice.</li>
              <li>If a round fails and you cancel it, you get it back.</li>
              <li>A deleted round still counts.</li>
              <li>Rounds come back on the 1st of each month, Pakistan time.</li>
            </ul>
          </section>
        </div>
      </Board>
    </>
  );
}
