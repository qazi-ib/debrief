import type { Metadata } from "next";
import Room from "@/components/Room/Room";

export const metadata: Metadata = {
  title: "Debrief: homepage first screen",
  description:
    "For World Schools debate coaches: upload a round, check Debrief's draft decision and feedback for every speaker, then download the PDF.",
};

// The approved first screen, from components/Room (the real homepage will use it too).
export default function LookHome() {
  return <Room />;
}
