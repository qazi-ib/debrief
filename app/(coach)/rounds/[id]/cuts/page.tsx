import { Suspense } from "react";
import Loading from "@/components/ui/Loading";
import CutsView from "./CutsView";

export default function CutsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CutsView />
    </Suspense>
  );
}
