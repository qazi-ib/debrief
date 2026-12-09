// Speech feedback: speeches.final_feedback is JSON shaped
// { worked: string, fixes: [string], next_round: string }.
// Read it without ever throwing, and clean it before it is saved.

export type Feedback = { worked: string; fixes: string[]; next_round: string };

function str(x: unknown): string {
  return typeof x === "string" ? x : "";
}

// settings.fixes_per_speaker is 1 to 3. If it is missing or odd, allow 3,
// the most a round can have, so no fix the coach wrote is hidden.
export function fixesPerSpeaker(settings: unknown): number {
  const s = settings && typeof settings === "object" ? (settings as Record<string, unknown>) : {};
  const n = Number(s.fixes_per_speaker);
  if (!Number.isFinite(n)) return 3;
  return Math.min(3, Math.max(1, Math.round(n)));
}

// The stored feedback as the boxes show it: always exactly `boxes` fix boxes.
export function readFeedback(raw: unknown, boxes: number): Feedback {
  const o =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fixes = (Array.isArray(o.fixes) ? o.fixes : []).map(str).slice(0, boxes);
  while (fixes.length < boxes) fixes.push("");
  return { worked: str(o.worked), fixes, next_round: str(o.next_round) };
}

// What is saved: empty fix boxes dropped, never more fixes than allowed.
export function feedbackToSave(f: Feedback, boxes: number): Feedback {
  return {
    worked: f.worked,
    fixes: f.fixes.filter((x) => x.trim() !== "").slice(0, boxes),
    next_round: f.next_round,
  };
}
