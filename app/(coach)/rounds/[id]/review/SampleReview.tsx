"use client";

// The review screen in sample mode, for the open judged debate on /sample.
//
//   import SampleReview from "@/app/(coach)/rounds/[id]/review/SampleReview";
//   <SampleReview round={...} speeches={[...]} words={...} audioUrl="..." />
//
// Props (column names as in PLAN.md; anything may be missing):
//   round     motion, info_slide, prop_team, opp_team, ai_call, ai_confidence,
//             ai_output, final_call, final_decision, final_team_feedback,
//             dissent, final_dissent, settings, needs_full_review,
//             review_reason, upload_mode
//   speeches  one entry per speech: position (1 to 8), content, strategy,
//             final_feedback (or draft_feedback), start_ms, end_ms, shaky,
//             urdu, heard, speaker_name. Speakers show as initials only
//             ("AK"), or as their role when there is no name.
//   words     round_transcripts.words: [[start_ms, end_ms, confidence, speaker, text], ...]
//   audioUrl  the recording to play (sample_audio_url), or nothing for no play buttons
//
// Nothing is saved, and there is no Approve, Reject or Delete. Scores can be
// changed and the style-gap check reacts. The page shows the "Sample" tag.
// Put it inside a Board; it brings its own headings from h2 down.

import ReviewScreen, { type SampleInput } from "./ReviewScreen";

export type SampleReviewProps = SampleInput;

export default function SampleReview({ round, speeches, words, audioUrl }: SampleReviewProps) {
  return <ReviewScreen sample={{ round, speeches, words, audioUrl }} />;
}
