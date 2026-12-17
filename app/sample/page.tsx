import type { Metadata } from "next";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import SampleView from "./SampleView";

// /sample: open to visitors, no account. The one judged debate anyone can
// open, from get_sample_round(), shown with the review screen's sample mode.
// Nothing is saved. SampleView.tsx does the reading.

export const metadata: Metadata = {
  title: "Sample debate · Debrief",
  description:
    "One judged debate anyone can open. Change a score and watch the check react. Nothing is saved.",
};

export default function SamplePage() {
  return (
    <>
      <PublicMenu />
      <Board width="read">
        <SampleView />
      </Board>
    </>
  );
}
