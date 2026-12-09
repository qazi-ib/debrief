// POST /api/decision: sends the coach's decision on a round to n8n
// (debrief-decision). Body: { round_id, action, new_call?, style_gap_confirmed? }.
// The page sends the coach's token as Authorization: Bearer, and this route
// forwards it unchanged.

import { badRequest, forwardToN8n } from "@/lib/n8n";

export const maxDuration = 30;

const ACTIONS = ["approve", "change_call", "reject", "cancel", "delete"];
const CALLS = ["prop", "opp"];

export async function POST(request: Request): Promise<Response> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return badRequest();
  }
  const { round_id, action, new_call, style_gap_confirmed } = (input ??
    {}) as Record<string, unknown>;

  if (typeof round_id !== "string" || !round_id) return badRequest();
  if (typeof action !== "string" || !ACTIONS.includes(action)) return badRequest();
  if (new_call !== undefined && (typeof new_call !== "string" || !CALLS.includes(new_call))) {
    return badRequest();
  }
  if (style_gap_confirmed !== undefined && typeof style_gap_confirmed !== "boolean") {
    return badRequest();
  }

  const body: { round_id: string } & Record<string, unknown> = { round_id, action };
  if (new_call !== undefined) body.new_call = new_call;
  if (style_gap_confirmed !== undefined) body.style_gap_confirmed = style_gap_confirmed;

  return forwardToN8n(request, process.env.N8N_DECISION_URL, body);
}
