import { Suspense } from "react";
import ReviewView from "./ReviewView";

export default function ReviewPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <ReviewView />
    </Suspense>
  );
}
