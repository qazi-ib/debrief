"use client";

// The review page: /rounds/[id]/review. A coach's own round, read from
// Supabase and saved as the coach works. The screen itself is ReviewScreen.tsx,
// which /sample also uses (through SampleReview.tsx).

import { useParams } from "next/navigation";
import ReviewScreen from "./ReviewScreen";

export default function ReviewView() {
  const { id } = useParams<{ id: string }>();
  return <ReviewScreen key={id} roundId={id} />;
}
