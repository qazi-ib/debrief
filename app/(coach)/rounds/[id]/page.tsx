import { Suspense } from "react";
import RoundView from "./RoundView";

export default function RoundPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <RoundView />
    </Suspense>
  );
}
