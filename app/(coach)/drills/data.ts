// Everything the drills page reads and writes, and the plain words for what
// comes back. Reads are tolerant: an odd or missing field falls back to a
// general message and never crashes the page.
//
// The coach writes only the drills row when adding it (kind, motion_id,
// motion, side, argument, prep_seconds) and the recording, straight to the
// private audio bucket at {user id}/drills/{drill id}. n8n writes everything
// else (status, feedback). coach_id is never sent: the database fills it.

import { supabase } from "@/lib/supabase";
import type { Side } from "@/lib/positions";

// The two drills. The values stored in drills.kind.
// TODO: Qazi, PLAN.md doesn't spell out the values of drills.kind. These are
// "case" and "rebuttal"; change them here if n8n expects something else.
export type Kind = "case" | "rebuttal";
export const KIND_VALUE: Record<Kind, string> = { case: "case", rebuttal: "rebuttal" };
export const KIND_LABEL: Record<Kind, string> = { case: "Make a case", rebuttal: "Rebut this" };

export function kindOf(value: unknown): Kind {
  const v = String(value ?? "").toLowerCase();
  return v.startsWith("rebut") ? "rebuttal" : "case";
}

export const SIDE_LABEL: Record<Side, string> = { prop: "Prop", opp: "Opp" };
export const SIDE_LONG: Record<Side, string> = { prop: "Proposition", opp: "Opposition" };

export function sideOfValue(value: unknown): Side | null {
  const v = String(value ?? "").toLowerCase();
  if (v.startsWith("prop") || v === "gov") return "prop";
  if (v.startsWith("opp")) return "opp";
  return null;
}

// ---------- Small readers ----------

type Row = Record<string, unknown>;

function str(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

// The first non-empty text among these keys.
function pick(row: Row | null | undefined, keys: string[]): string {
  if (!row) return "";
  for (const key of keys) {
    const s = str(row[key]);
    if (s) return s;
  }
  return "";
}

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function asObject(value: unknown): Row | null {
  if (typeof value === "string") {
    try {
      return asObject(JSON.parse(value));
    } catch {
      return null;
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
}

// ---------- Drills left today ----------

export type Left = { limit: number; used: number };

export async function loadDrillsLeft(): Promise<Left | null> {
  const { data, error } = await supabase.rpc("drills_left");
  if (error) return null;
  const row = asObject(Array.isArray(data) ? data[0] : data);
  const limit = num(row?.limit);
  const used = num(row?.used);
  if (limit === null || used === null) return null;
  return { limit, used };
}

// ---------- Motions ----------

export type Motion = {
  id: string;
  motion: string;
  // One argument for each side.
  argument: Record<Side, string>;
};

function toMotion(row: Row): Motion | null {
  const id = str(row.id);
  const motion = pick(row, ["motion", "text", "title"]);
  if (!id || !motion) return null;
  const args = asObject(row.arguments);
  return {
    id,
    motion,
    argument: {
      prop:
        pick(row, ["prop_argument", "argument_prop", "prop_arg", "prop"]) ||
        pick(args, ["prop"]),
      opp:
        pick(row, ["opp_argument", "argument_opp", "opp_arg", "opp"]) || pick(args, ["opp"]),
    },
  };
}

export async function loadMotions(): Promise<Motion[] | null> {
  const { data, error } = await supabase.from("motions").select("*").limit(1000);
  if (error || !Array.isArray(data)) return null;
  return data.map((r) => toMotion(r as Row)).filter((m): m is Motion => m !== null);
}

// ---------- Drills ----------

export type Fix = { problem: string; trySaying: string };

export type Feedback = {
  headline: string;
  worked: string[];
  fixes: Fix[];
  // Rebuttals only: did the speech answer the argument it was given?
  hitThePoint: { verdict: "yes" | "partly" | "no" | null; text: string } | null;
  stronger: string;
  practiseNext: string[];
  heard: string;
};

export type Drill = {
  id: string;
  kind: Kind;
  motion: string;
  side: Side | null;
  argument: string;
  status: string;
  reason: string;
  createdAt: string;
  feedback: Feedback | null;
  // The transcript, if n8n keeps it on the row rather than in feedback.
  transcript: string;
};

function list(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(str).filter(Boolean);
  const s = str(value);
  return s ? [s] : [];
}

function verdictOf(value: unknown): "yes" | "partly" | "no" | null {
  if (value === true) return "yes";
  if (value === false) return "no";
  const v = str(value).toLowerCase();
  if (["yes", "hit", "true"].includes(v)) return "yes";
  if (["partly", "partial", "partially", "some"].includes(v)) return "partly";
  if (["no", "missed", "false"].includes(v)) return "no";
  return null;
}

function hitOf(value: unknown): Feedback["hitThePoint"] {
  if (value === undefined || value === null || value === "") return null;
  const obj = asObject(value);
  if (obj) {
    const verdict = verdictOf(obj.verdict ?? obj.hit ?? obj.answer ?? obj.result);
    const text = pick(obj, ["why", "reason", "text", "note", "explanation"]);
    return verdict || text ? { verdict, text } : null;
  }
  const verdict = verdictOf(value);
  if (verdict) return { verdict, text: "" };
  const text = str(value);
  return text ? { verdict: null, text } : null;
}

export function toFeedback(value: unknown): Feedback | null {
  const fb = asObject(value);
  if (!fb) return null;
  const rawFixes = Array.isArray(fb.fixes) ? fb.fixes : [];
  const fixes: Fix[] = rawFixes
    .map((f) => {
      const o = asObject(f);
      if (!o) {
        const s = str(f);
        return s ? { problem: s, trySaying: "" } : null;
      }
      return {
        problem: pick(o, ["problem", "issue", "fix", "what"]),
        trySaying: pick(o, ["try_saying", "trySaying", "try", "say", "instead"]),
      };
    })
    .filter((f): f is Fix => !!f && !!(f.problem || f.trySaying))
    .slice(0, 2);
  const out: Feedback = {
    headline: pick(fb, ["headline", "summary", "title"]),
    worked: list(fb.worked ?? fb.what_worked),
    fixes,
    hitThePoint: hitOf(fb.hit_the_point ?? fb.hitThePoint),
    stronger: pick(fb, ["stronger_version", "stronger", "strongerVersion"]),
    practiseNext: list(fb.practise_next ?? fb.practice_next ?? fb.next ?? fb.practise),
    heard: pick(fb, ["what_we_heard", "heard", "transcript"]),
  };
  const empty =
    !out.headline &&
    out.worked.length === 0 &&
    out.fixes.length === 0 &&
    !out.stronger &&
    out.practiseNext.length === 0 &&
    !out.heard;
  return empty ? null : out;
}

export function toDrill(row: Row): Drill | null {
  const id = str(row.id);
  if (!id) return null;
  return {
    id,
    kind: kindOf(row.kind),
    motion: pick(row, ["motion"]),
    side: sideOfValue(row.side),
    argument: pick(row, ["argument"]),
    status: pick(row, ["status"]).toLowerCase(),
    reason: pick(row, ["reason", "error", "failure_reason", "fail_reason", "status_reason"]),
    createdAt: pick(row, ["created_at"]),
    feedback: toFeedback(row.feedback),
    transcript: pick(row, ["transcript"]),
  };
}

export function isDone(d: Drill): boolean {
  return d.status === "done";
}
export function isFailed(d: Drill): boolean {
  return d.status === "failed";
}
// Saved, but n8n never took it (for example the daily limit was reached).
export function isNotSent(d: Drill): boolean {
  return d.status === "" || d.status === "draft";
}

export async function loadDrills(): Promise<Drill[] | null> {
  const { data, error } = await supabase.from("drills").select("*").limit(200);
  if (error || !Array.isArray(data)) return null;
  const drills = data.map((r) => toDrill(r as Row)).filter((d): d is Drill => d !== null);
  // Newest first.
  return drills.sort((a, b) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0));
}

export async function loadDrill(id: string): Promise<Drill | null> {
  const { data, error } = await supabase.from("drills").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toDrill(data as Row);
}

export type NewDrill = {
  kind: Kind;
  motionId: string;
  motion: string;
  side: Side;
  argument: string | null;
  prepSeconds: number;
};

export async function addDrill(d: NewDrill): Promise<string | null> {
  const { data, error } = await supabase
    .from("drills")
    .insert({
      kind: KIND_VALUE[d.kind],
      motion_id: d.motionId,
      motion: d.motion,
      side: d.side,
      argument: d.argument,
      prep_seconds: Math.max(0, Math.round(d.prepSeconds)),
    })
    .select("id")
    .single();
  if (error || !data) {
    console.error("Could not add the drill:", error?.message);
    return null;
  }
  return str((data as Row).id) || null;
}

// ---------- The recording ----------

function isAlreadyThere(error: unknown): boolean {
  const e = error as { message?: string; statusCode?: string; status?: number; error?: string };
  return (
    e?.statusCode === "409" ||
    e?.status === 409 ||
    e?.error === "Duplicate" ||
    (e?.message ?? "").toLowerCase().includes("already exists")
  );
}

export type UploadResult = "done" | "failed" | "signed_out";

// Straight from the browser to Storage. upsert is off: a file that is already
// there (a second try) counts as done.
export async function uploadRecording(drillId: string, file: Blob): Promise<UploadResult> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return "signed_out";
  const contentType = (file.type || "audio/webm").split(";")[0];
  // Raw bytes, so Storage gets the audio type itself rather than a form.
  let body: ArrayBuffer;
  try {
    body = await file.arrayBuffer();
  } catch {
    return "failed";
  }
  const { error } = await supabase.storage
    .from("audio")
    .upload(`${userId}/drills/${drillId}`, body, { contentType, upsert: false });
  if (!error || isAlreadyThere(error)) return "done";
  console.error("Could not upload the drill:", error.message);
  return "failed";
}

// ---------- /api/drill ----------

export type StartResult =
  | { ok: true }
  | { ok: false; kind: "limit" | "signin" | "retry" | "plain"; message: string };

const SIGN_IN = "You're signed out. Sign in, then open this drill from your past drills.";
const NOT_YOURS = "This drill belongs to another account.";
const NOT_NOW = "This drill is already on its way. Refresh the page to see where it is.";
const OUR_SIDE = "Something on our side didn't work. Your recording is saved. Try again.";
const NO_ANSWER = "We didn't hear back in time. Your recording is saved. Try again.";

export function limitMessage(limit: number | null | undefined): string {
  return `That's your ${limit ?? 5} drills for today. Come back tomorrow.`;
}

export async function startDrill(drillId: string, limit: number | null): Promise<StartResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, kind: "signin", message: SIGN_IN };

  let status: number;
  try {
    const res = await fetch("/api/drill", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ drill_id: drillId }),
    });
    status = res.status;
  } catch {
    return { ok: false, kind: "retry", message: OUR_SIDE };
  }
  if (status >= 200 && status < 300) return { ok: true };
  if (status === 401) return { ok: false, kind: "signin", message: SIGN_IN };
  if (status === 402) return { ok: false, kind: "limit", message: limitMessage(limit) };
  if (status === 403) return { ok: false, kind: "plain", message: NOT_YOURS };
  if (status === 409) return { ok: false, kind: "plain", message: NOT_NOW };
  if (status === 504) return { ok: false, kind: "retry", message: NO_ANSWER };
  return { ok: false, kind: "retry", message: OUR_SIDE };
}
