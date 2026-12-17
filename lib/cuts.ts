// The cuts page (/rounds/[id]/cuts): where each of the 8 speeches starts and
// ends in a one-recording round. PLAN.md section 4.
//
// The pure parts (reading the database's shapes, the word shape of the
// recording, moving an edge without overlaps) and the browser side of
// /api/cuts, which sends the coach's Supabase token as Authorization: Bearer
// and turns the answer into plain words. Never shows raw JSON or a status
// number, and never crashes on an odd body.

import { supabase } from "@/lib/supabase";

export type Cut = { position: number; start_ms: number; end_ms: number };
// round_transcripts.words: [start_ms, end_ms, confidence, speaker, text]
export type Word = [number, number, number, string, string];

// The shape of the recording: words in each 5 seconds.
export const BIN_MS = 5000;
// No speech can be shorter than this while its edges are moved.
export const MIN_SPEECH_MS = 1000;
// A speech under this is marked in amber.
export const SHORT_MS = 30_000;
// Edges land on tenths of a second when dragged.
const SNAP_MS = 100;

// ---- Reading what the database sent ------------------------------------------

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

// The words, oldest first. Anything that isn't a word is left out.
export function parseWords(raw: unknown): Word[] {
  let list = raw;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];
  const out: Word[] = [];
  for (const w of list) {
    if (!Array.isArray(w)) continue;
    const start = num(w[0]);
    const end = num(w[1]);
    const text = typeof w[4] === "string" ? w[4].trim() : "";
    if (start === null || !text) continue;
    out.push([start, end ?? start, num(w[2]) ?? 1, typeof w[3] === "string" ? w[3] : "", text]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

// The AI's 8 cuts, one per position, in order. Null when there aren't 8 good
// ones (the page then splits the recording evenly as a starting point).
export function parseCuts(raw: unknown): Cut[] | null {
  let list = raw;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) return null;
  const byPosition = new Map<number, Cut>();
  for (const c of list) {
    if (!c || typeof c !== "object") continue;
    const o = c as Record<string, unknown>;
    const position = num(o.position);
    const start = num(o.start_ms);
    const end = num(o.end_ms);
    if (position === null || start === null || end === null) continue;
    if (!Number.isInteger(position) || position < 1 || position > 8) continue;
    byPosition.set(position, {
      position,
      start_ms: Math.max(0, Math.round(start)),
      end_ms: Math.max(0, Math.round(end)),
    });
  }
  if (byPosition.size !== 8) return null;
  return [1, 2, 3, 4, 5, 6, 7, 8].map((p) => byPosition.get(p) as Cut);
}

// 8 equal parts: only when the database has no usable cuts.
export function evenCuts(durationMs: number): Cut[] {
  const part = Math.max(MIN_SPEECH_MS, Math.floor(durationMs / 8));
  return [1, 2, 3, 4, 5, 6, 7, 8].map((position, i) => ({
    position,
    start_ms: i * part,
    end_ms: (i + 1) * part,
  }));
}

// How long the recording is: the transcript's own length, else its last word,
// and never shorter than the last cut.
export function recordingLength(durationMs: unknown, words: Word[], cuts: Cut[] | null): number {
  const given = num(durationMs) ?? 0;
  const lastWord = words.length ? words[words.length - 1][1] : 0;
  const lastCut = cuts ? Math.max(...cuts.map((c) => c.end_ms)) : 0;
  return Math.max(given, lastWord, lastCut, MIN_SPEECH_MS * 8);
}

// ---- The shape of the recording ----------------------------------------------

// How many words start in each 5 seconds.
export function wordsPerBin(words: Word[], durationMs: number): number[] {
  const bins = new Array<number>(Math.max(1, Math.ceil(durationMs / BIN_MS))).fill(0);
  for (const w of words) {
    const i = Math.min(bins.length - 1, Math.max(0, Math.floor(w[0] / BIN_MS)));
    bins[i] += 1;
  }
  return bins;
}

// The index of the first word that starts at or after ms.
function firstAtOrAfter(words: Word[], ms: number): number {
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (words[mid][0] < ms) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// The words that start inside [start, end).
export function wordsIn(words: Word[], startMs: number, endMs: number): Word[] {
  return words.slice(firstAtOrAfter(words, startMs), firstAtOrAfter(words, endMs));
}

export function joinWords(words: Word[]): string {
  return words.map((w) => w[4]).join(" ");
}

// The words either side of a point: what the coach hears right there.
export function wordsAround(
  words: Word[],
  ms: number,
  count = 5,
): { before: string; after: string } {
  const i = firstAtOrAfter(words, ms);
  return {
    before: joinWords(words.slice(Math.max(0, i - count), i)),
    after: joinWords(words.slice(i, i + count)),
  };
}

// ---- Moving an edge ------------------------------------------------------------

export type Edge = "start" | "end";

// Moves one edge of one speech to ms, kept between its neighbours: speeches
// never overlap, never swap places, and none gets shorter than a second.
// Returns new cuts (the old ones are left as they were).
export function moveEdge(
  cuts: Cut[],
  position: number,
  edge: Edge,
  ms: number,
  durationMs: number,
): Cut[] {
  const i = cuts.findIndex((c) => c.position === position);
  if (i < 0) return cuts;
  const c = cuts[i];
  const prevEnd = i > 0 ? cuts[i - 1].end_ms : 0;
  const nextStart = i < cuts.length - 1 ? cuts[i + 1].start_ms : durationMs;
  let lo: number;
  let hi: number;
  if (edge === "start") {
    lo = prevEnd;
    hi = c.end_ms - MIN_SPEECH_MS;
  } else {
    lo = c.start_ms + MIN_SPEECH_MS;
    hi = nextStart;
  }
  // If the cuts came in tangled, never push an edge the wrong way.
  if (hi < lo) return cuts;
  const value = Math.round(Math.min(hi, Math.max(lo, ms)));
  if (value === c[edge === "start" ? "start_ms" : "end_ms"]) return cuts;
  const next = cuts.slice();
  next[i] = edge === "start" ? { ...c, start_ms: value } : { ...c, end_ms: value };
  return next;
}

export function snap(ms: number): number {
  return Math.round(ms / SNAP_MS) * SNAP_MS;
}

// True when every speech starts after the one before ends, and has a length.
export function inOrder(cuts: Cut[]): boolean {
  for (let i = 0; i < cuts.length; i++) {
    if (cuts[i].position !== i + 1) return false;
    if (cuts[i].end_ms <= cuts[i].start_ms) return false;
    if (i > 0 && cuts[i].start_ms < cuts[i - 1].end_ms) return false;
  }
  return cuts.length === 8;
}

export function sameCuts(a: Cut[], b: Cut[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (c, i) =>
        c.position === b[i].position && c.start_ms === b[i].start_ms && c.end_ms === b[i].end_ms,
    )
  );
}

// ---- Times as words --------------------------------------------------------------

// "4:05", or "1:02:09" past an hour.
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// "4 minutes 5 seconds", for screen readers.
export function spokenLength(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (m) parts.push(`${m} minute${m === 1 ? "" : "s"}`);
  if (s || !m) parts.push(`${s} second${s === 1 ? "" : "s"}`);
  return parts.join(" ");
}

// ---- Sending the cuts ----------------------------------------------------------

export type CutsResult =
  | { ok: true }
  // kind tells the page what to offer next to the message.
  | { ok: false; kind: "signin" | "plain"; message: string };

// The coach's brief for this page (Build Plan v3.1, section 8, step 4).
export const BAD_CUTS = "Two speeches overlap, or one is out of order.";
const EMPTY_SPEECH = "One speech has no words in it.";
const ALREADY_JUDGING = "This round is already being judged.";
const OUR_SIDE = "Something on our side didn't work. Nothing is lost.";
// WORDING.md's lines for these two answers elsewhere on the site.
const SIGN_IN = "You're signed out. Sign in and try again. Your changes are saved.";
const NOT_YOURS = "This round belongs to another account.";

// The reason: body.error, else body.code, else body.reason.
function reasonOf(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  for (const key of ["error", "code", "reason"]) {
    if (typeof b[key] === "string" && b[key]) return b[key] as string;
  }
  return "";
}

export async function sendCuts(roundId: string, cuts: Cut[]): Promise<CutsResult> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, kind: "signin", message: SIGN_IN };

  let status: number;
  let body: unknown = null;
  try {
    const res = await fetch("/api/cuts", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        round_id: roundId,
        cuts: cuts.map((c) => ({ position: c.position, start_ms: c.start_ms, end_ms: c.end_ms })),
      }),
    });
    status = res.status;
    try {
      body = JSON.parse(await res.text());
    } catch {
      body = null;
    }
  } catch {
    return { ok: false, kind: "plain", message: OUR_SIDE };
  }

  if (status >= 200 && status < 300) return { ok: true };
  if (status === 400) {
    const reason = reasonOf(body);
    if (reason === "bad_cuts") return { ok: false, kind: "plain", message: BAD_CUTS };
    if (reason === "empty_speech") return { ok: false, kind: "plain", message: EMPTY_SPEECH };
  }
  if (status === 409) return { ok: false, kind: "plain", message: ALREADY_JUDGING };
  if (status === 401) return { ok: false, kind: "signin", message: SIGN_IN };
  if (status === 403) return { ok: false, kind: "plain", message: NOT_YOURS };
  return { ok: false, kind: "plain", message: OUR_SIDE };
}
