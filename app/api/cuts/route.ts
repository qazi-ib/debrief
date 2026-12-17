// POST /api/cuts: sends the coach's checked cuts for a one-recording round to
// n8n (debrief-cuts). Body: { round_id, cuts }, where cuts is all 8 speeches as
// { position, start_ms, end_ms }. The page sends the coach's token as
// Authorization: Bearer, and this route forwards it unchanged. n8n checks the
// cuts themselves (400 bad_cuts, empty_speech); this route only checks shape.

import { badRequest, forwardToN8n } from "@/lib/n8n";

export const maxDuration = 30;

function whole(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

export async function POST(request: Request): Promise<Response> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return badRequest();
  }
  const { round_id, cuts } = (input ?? {}) as Record<string, unknown>;

  if (typeof round_id !== "string" || !round_id) return badRequest();
  if (!Array.isArray(cuts) || cuts.length !== 8) return badRequest();

  const clean: { position: number; start_ms: number; end_ms: number }[] = [];
  for (const c of cuts) {
    if (!c || typeof c !== "object") return badRequest();
    const { position, start_ms, end_ms } = c as Record<string, unknown>;
    if (!whole(position) || position < 1 || position > 8) return badRequest();
    if (!whole(start_ms) || !whole(end_ms)) return badRequest();
    clean.push({ position, start_ms, end_ms });
  }
  if (new Set(clean.map((c) => c.position)).size !== 8) return badRequest();
  clean.sort((a, b) => a.position - b.position);

  return forwardToN8n(request, process.env.N8N_CUTS_URL, { round_id, cuts: clean });
}
