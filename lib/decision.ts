// Browser side of /api/decision. Sends the coach's Supabase token as
// Authorization: Bearer, and turns the answer into plain words.
// Never shows raw JSON or a status number, and never crashes on an odd body.

import { supabase } from "@/lib/supabase";

export type DecisionAction = "approve" | "change_call" | "reject" | "cancel" | "delete";

export type DecisionResult =
  | { ok: true }
  // kind tells the page what to offer next to the message.
  | { ok: false; kind: "signin" | "retry" | "plain"; message: string };

// TODO: wording. All messages below are placeholders until WORDING.md.
const SIGN_IN = "Please sign in again.";
const NOT_FOUND = "Round not found.";
const OUR_SIDE = "Something on our side didn't work. Nothing is lost.";
const CANT_CHANGE = "This round can't be changed now. Refresh the page.";
const CANT_NOW = "This can't be done right now. Refresh the page.";

const APPROVE_409: Record<string, string> = {
  wrong_status: "This round can't be approved now. Refresh the page.",
  style_gap_unconfirmed: "Tick 'My style scores cover this' first.",
  style_gap_impossible: "No style scores can cover this gap. Change the call or a score.",
  decision_missing: "Write the decision text first.",
};

// The 409 reason: body.error, else body.code, else body.reason.
function reasonOf(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  for (const key of ["error", "code", "reason"]) {
    if (typeof b[key] === "string" && b[key]) return b[key] as string;
  }
  return "";
}

function conflictMessage(action: DecisionAction, reason: string): string {
  if (action === "approve" && APPROVE_409[reason]) return APPROVE_409[reason];
  if (action !== "approve" && reason === "wrong_status") return CANT_CHANGE;
  return CANT_NOW;
}

export async function sendDecision(
  roundId: string,
  action: DecisionAction,
  extra: { new_call?: "prop" | "opp"; style_gap_confirmed?: boolean } = {},
): Promise<DecisionResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, kind: "signin", message: SIGN_IN };

  let status: number;
  let body: unknown = null;
  try {
    const res = await fetch("/api/decision", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ round_id: roundId, action, ...extra }),
    });
    status = res.status;
    try {
      body = JSON.parse(await res.text());
    } catch {
      body = null;
    }
  } catch {
    return { ok: false, kind: "retry", message: OUR_SIDE };
  }

  if (status === 200) return { ok: true };
  if (status === 401) return { ok: false, kind: "signin", message: SIGN_IN };
  if (status === 403) return { ok: false, kind: "plain", message: NOT_FOUND };
  if (status === 409) {
    return { ok: false, kind: "plain", message: conflictMessage(action, reasonOf(body)) };
  }
  return { ok: false, kind: "retry", message: OUR_SIDE };
}
