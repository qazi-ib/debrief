import type { Metadata } from "next";
import SampleView from "./SampleView";

// /sample: open to visitors and coaches alike. The one judged debate anyone
// can open, read from supabase.rpc('get_sample_round') in the browser
// (SampleView).

export const metadata: Metadata = {
  title: "Sample debate · Debrief",
  description:
    "One judged debate anyone can open: the call, the clashes and the feedback for every speaker. Nothing is saved.",
};

export default function SamplePage() {
  return <SampleView />;
}
