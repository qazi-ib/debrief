import type { Metadata } from "next";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import PlanCards from "@/components/plans/PlanCards";
import SoftFolds from "@/components/fold/SoftFolds";

export const metadata: Metadata = {
  title: "Pricing · Debrief",
};

// Only the two plan cards and their test-mode line show at first, big and
// calm. Every other fact sits behind two things you tap to open. They are
// <details>, so they open before scripts load and the words are always in
// the page for search and screen readers. SoftFolds lets them arrive after
// the cards land, and opens and closes them softly.

export default function PricingPage() {
  return (
    <>
      <PublicMenu />
      <Board>
        <h1 className="sr-only">Pricing</h1>

        <div className="pricing-plans">
          <PlanCards heading="h2" selfLand />
        </div>

        <SoftFolds className="pricing-more" items=":scope > .disclose" firstDelay={1000} rise={10}>
          <details className="disclose">
            <summary>
              <span>Every round includes</span>
              <Chevron />
            </summary>
            <div className="disclose__body">
              <p>
                Debrief drafts the decision and every speaker&apos;s feedback for a World Schools
                round. You check it, approve it and download the PDF.
              </p>
              <ul className="mt-5 list-disc space-y-2 pl-6">
                <li>One recording of the whole debate, or one file per speech.</li>
                <li>
                  A draft call, the clashes, and content and strategy scores for every speech
                </li>
                <li>
                  Feedback for each speaker: what worked, up to 3 fixes, and one thing for next
                  round
                </li>
                <li>A PDF you download after you approve</li>
              </ul>
              <p className="mt-5 text-fg-2">
                Debrief scores content and strategy only. You add style on your own ballot.
              </p>
            </div>
          </details>

          <details className="disclose">
            <summary>
              <span>How rounds are counted</span>
              <Chevron />
            </summary>
            <div className="disclose__body">
              <ul className="list-disc space-y-2 pl-6">
                <li>A round counts when you press Judge.</li>
                <li>Trying again after a failure never counts twice.</li>
                <li>If a round fails and you cancel it, you get it back.</li>
                <li>A deleted round still counts.</li>
                <li>Rounds come back on the 1st of each month, Pakistan time.</li>
              </ul>
              <ul className="mt-5 space-y-1 text-fg-2">
                <li>No card needed for Free.</li>
                <li>Upgrade to Coach any time from Your rounds.</li>
              </ul>
            </div>
          </details>
        </SoftFolds>
      </Board>
    </>
  );
}

function Chevron() {
  return (
    <svg
      className="disclose__mark"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
