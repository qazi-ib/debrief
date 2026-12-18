import type { Metadata } from "next";
import DrillsView from "./DrillsView";

export const metadata: Metadata = {
  title: "Drills · Debrief",
};

export default function DrillsPage() {
  return <DrillsView />;
}
