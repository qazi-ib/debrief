// POST /api/start: asks n8n (debrief-start) to start judging a round.
// Body: { round_id, retry }. The page sends the coach's token as
// Authorization: Bearer, and this route forwards it unchanged.

import { badRequest, forwardToN8n } from "@/lib/n8n";

export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return badRequest();
  }
  const { round_id, retry } = (input ?? {}) as Record<string, unknown>;
  if (typeof round_id !== "string" || !round_id || typeof retry !== "boolean") {
    return badRequest();
  }

  return forwardToN8n(request, process.env.N8N_START_URL, { round_id, retry });
}
