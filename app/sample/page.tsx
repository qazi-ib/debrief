import type { Metadata } from "next";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import EmptyState from "@/components/ui/EmptyState";

// /sample: open to visitors. The one judged debate anyone can open will live
// here (get_sample_round()). Until it is ready, this page says so.
// TODO: wording. Not in WORDING.md yet; written in its voice.

export const metadata: Metadata = {
  title: "Sample debate · Debrief",
  description: "One judged debate anyone can open. It will be ready soon.",
};

export default function SamplePage() {
  return (
    <>
      <PublicMenu />
      <Board width="read">
        <div className="flex flex-col items-start gap-6">
          <h1 className="page-title">Sample debate</h1>
          <span className="sample-tag">Sample</span>
          <EmptyState action={{ href: "/signup", label: "Sign up free" }}>
            The sample debate isn&rsquo;t ready yet. Soon you can open one judged debate here and
            see the call, the clashes and the feedback for every speaker.
          </EmptyState>
        </div>
      </Board>
    </>
  );
}
