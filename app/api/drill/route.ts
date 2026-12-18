// POST /api/drill: asks n8n (debrief-drill) to listen to a drill and write its
// feedback. Body: { drill_id }. The page sends the coach's token as
// Authorization: Bearer, and this route forwards it unchanged. It works like
// /api/decision: lib/n8n.ts gives n8n 20 seconds, logs one failed ai_runs row
// on a timeout (with no round_id) and answers 504 { "error": "no_answer" }.
// Otherwise n8n's status and JSON pass straight through (200, 401, 402
// drill_limit, 403 not_your_drill, 409 wrong_status, 500).

import { badRequest, forwardToN8n } from "@/lib/n8n";

export const maxDuration = 30;

export async function POST(request: Request): Promise<Response> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return badRequest();
  }
  const { drill_id } = (input ?? {}) as Record<string, unknown>;
  if (typeof drill_id !== "string" || !drill_id) return badRequest();

  return forwardToN8n(request, process.env.N8N_DRILL_URL, { drill_id });
}
