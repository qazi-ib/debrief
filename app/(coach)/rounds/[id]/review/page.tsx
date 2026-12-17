import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import ReviewView from "./ReviewView";

export default function ReviewPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ReviewView />
    </Suspense>
  );
}
