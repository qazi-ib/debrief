// Browser side of /api/start. Sends the coach's Supabase token as
// Authorization: Bearer, and turns the answer into plain words.
// Never shows raw JSON or a status number, and never crashes on an odd body.
// Used by /new (first start) and /rounds/[id] (Start judging, Try again).

import { supabase } from "@/lib/supabase";
import { karachiDate } from "@/lib/time";

export type StartResult =
  | { ok: true }
  // 402: the plan limit. Any field n8n didn't send is null.
  | { ok: false; kind: "limit"; status: 402; used: number | null; limit: number | null; resetsOn: string | null }
  // kind tells the page what to offer next to the message.
  // status is the HTTP status (0 when our route couldn't be reached).
  | { ok: false; kind: "signin" | "retry" | "plain"; status: number; message: string };

// Umair's wording (WORDING.md, "Other answers when Judge is pressed").
const SIGN_IN = "You're signed out. Sign in, then press Judge again. Your ballot and files are saved.";
const NOT_FOUND = "This round belongs to another account.";
const OUR_SIDE = "Something on our side didn't work. Nothing is lost.";
const ALREADY_RUNNING = "This round has already started. Refresh the page to see where it is.";
// TODO: wording. Not in WORDING.md: a 409 with an unknown reason, and a 402
// that doesn't say how many rounds were used.
const CANT_NOW = "This can't be done right now. Refresh the page.";
const LIMIT_FALLBACK = "You've used all your rounds for this month.";

// The 409 reason: body.error, else body.code, else body.reason.
function reasonOf(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  for (const key of ["error", "code", "reason"]) {
    if (typeof b[key] === "string" && b[key]) return b[key] as string;
  }
  return "";
}

// A count from the body: a number, or a number sent as text.
function count(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

export async function sendStart(roundId: string, retry: boolean): Promise<StartResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, kind: "signin", status: 401, message: SIGN_IN };

  let status: number;
  let body: unknown = null;
  try {
    const res = await fetch("/api/start", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ round_id: roundId, retry }),
    });
    status = res.status;
    try {
      body = JSON.parse(await res.text());
    } catch {
      body = null;
    }
  } catch {
    return { ok: false, kind: "retry", status: 0, message: OUR_SIDE };
  }

  if (status === 200) return { ok: true };
  if (status === 401) return { ok: false, kind: "signin", status, message: SIGN_IN };
  if (status === 403) return { ok: false, kind: "plain", status, message: NOT_FOUND };
  if (status === 402) {
    const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    return {
      ok: false,
      kind: "limit",
      status: 402,
      used: count(b.used),
      limit: count(b.limit),
      resetsOn: typeof b.resets_on === "string" && b.resets_on ? b.resets_on : null,
    };
  }
  if (status === 409) {
    const message = reasonOf(body) === "wrong_status" ? ALREADY_RUNNING : CANT_NOW;
    return { ok: false, kind: "plain", status, message };
  }
  return { ok: false, kind: "retry", status, message: OUR_SIDE };
}

// "You've used 2 of your 2 rounds this month. They come back on 1 Jan 2027."
export function limitMessage(r: { used: number | null; limit: number | null; resetsOn: string | null }): string {
  const back = karachiDate(r.resetsOn);
  if (r.used !== null && r.limit !== null && back) {
    return `You've used ${r.used} of your ${r.limit} rounds this month. They come back on ${back}.`;
  }
  if (r.used !== null && r.limit !== null) {
    return `You've used ${r.used} of your ${r.limit} rounds this month.`;
  }
  return LIMIT_FALLBACK;
}
