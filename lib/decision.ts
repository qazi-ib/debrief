// Browser side of /api/decision. Sends the coach's Supabase token as
// Authorization: Bearer, and turns the answer into plain words.
// Never shows raw JSON or a status number, and never crashes on an odd body.

import { supabase } from "@/lib/supabase";

export type DecisionAction = "approve" | "change_call" | "reject" | "cancel" | "delete";

export type DecisionResult =
  | { ok: true }
  // kind tells the page what to offer next to the message.
  | { ok: false; kind: "signin" | "retry" | "plain"; message: string };

// Umair's wording (WORDING.md, "Answers from the decision workflow").
// {called} is filled in by the review page with the called team's name.
const SIGN_IN = "You're signed out. Sign in and try again. Your edits are saved.";
const NOT_FOUND = "This round belongs to another account.";
const OUR_SIDE = "Something on our side didn't work. Nothing is lost. Try again.";
const CANT_CHANGE = "This round can't do that now. Refresh the page to see where it is.";
// TODO: wording. Not in WORDING.md: a 409 with an unknown reason.
const CANT_NOW = "This can't be done right now. Refresh the page.";

const APPROVE_409: Record<string, string> = {
  wrong_status: "This round can't do that now. Refresh the page to see where it is.",
  style_gap_unconfirmed:
    "{called} isn't ahead on content and strategy. Tick \"My style scores cover this\" to approve.",
  style_gap_impossible:
    "The gap is 28 or more, so no style scores can cover it. Change the call or a score.",
  decision_missing: "The decision text is empty. Write a decision to approve.",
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
