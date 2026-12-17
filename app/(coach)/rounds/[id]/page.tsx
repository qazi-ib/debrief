import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import RoundView from "./RoundView";

export default function RoundPage() {
  return (
    <Suspense fallback={<Loading />}>
      <RoundView />
    </Suspense>
  );
}
