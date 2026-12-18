// Reads the judge JSON (rounds.ai_output, PLAN.md section 3 "Judge output").
// An AI writes it, so every field may be missing or the wrong shape. These
// helpers never throw: anything odd comes back empty and the page skips it.

export type Side = "prop" | "opp";

export type Quote = { position: number; text: string };
export type Clash = {
  title: string;
  prop_case: string;
  opp_case: string;
  winner: Side | null;
  margin: string;
  tipping_point: string;
  quotes: Quote[];
};
export type CheckMe = {
  rank: number;
  position: number | null;
  quote: string;
  why: string;
  could_change_winner: boolean;
};
export type Flags = {
  unclear: unknown[];
  urdu_skipped: unknown[];
  timing: unknown[];
  label_changes: unknown[];
  ignored_instructions: unknown[];
};
export type JudgeOutput = {
  deciding_clash: number | null;
  other_way_clash: string;
  burdens: { prop: string; opp: string };
  clashes: Clash[];
  score_reasons: Record<number, string>;
  check_me: CheckMe[];
  decision_text: string;
  flags: Flags;
};

function obj(x: unknown): Record<string, unknown> | null {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null;
}
function arr(x: unknown): unknown[] {
  return Array.isArray(x) ? x : [];
}
function str(x: unknown): string {
  return typeof x === "string" ? x : "";
}
function num(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x))) return Number(x);
  return null;
}
export function side(x: unknown): Side | null {
  return x === "prop" || x === "opp" ? x : null;
}
function position(x: unknown): number | null {
  const n = num(x);
  return n !== null && Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
}

// The judge sometimes writes its own field into the sentence, e.g.
// "… (could_change_winner: true)". Take that out so a coach never sees it,
// and report whether it said true so the tag can still show.
const RAW_FLAG =
  /[\s,;:\-–—]*[(\[]?\s*["'`]?could[_ ]change[_ ](?:the[_ ])?winner["'`]?\s*[:=]\s*["'`]?(true|false)["'`]?\s*[)\]]?/gi;

function cleanWhy(text: string): { text: string; saysTrue: boolean } {
  let saysTrue = false;
  const cleaned = text
    .replace(RAW_FLAG, (_m, v: string) => {
      if (v.toLowerCase() === "true") saysTrue = true;
      return "";
    })
    .replace(/\s+([.,;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,;:.\-–—]+/, "")
    .replace(/[\s,;:\-–—]+$/, "")
    .trim();
  return { text: cleaned, saysTrue };
}

// True when there is nothing to review: null, not an object, or {}.
export function isEmptyOutput(raw: unknown): boolean {
  const o = obj(raw);
  return !o || Object.keys(o).length === 0;
}

export function readJudgeOutput(raw: unknown): JudgeOutput {
  const o = obj(raw) ?? {};

  const clashes: Clash[] = arr(o.clashes)
    .map(obj)
    .filter((c): c is Record<string, unknown> => c !== null)
    .map((c) => ({
      title: str(c.title),
      prop_case: str(c.prop_case),
      opp_case: str(c.opp_case),
      winner: side(c.winner),
      margin: str(c.margin),
      tipping_point: str(c.tipping_point),
      quotes: arr(c.quotes)
        .map(obj)
        .filter((q): q is Record<string, unknown> => q !== null)
        .map((q) => ({ position: position(q.position) ?? 0, text: str(q.text) }))
        .filter((q) => q.position > 0 && q.text.trim() !== ""),
    }));

  const score_reasons: Record<number, string> = {};
  for (const s of arr(o.speeches)) {
    const so = obj(s);
    const p = so ? position(so.position) : null;
    if (so && p !== null && str(so.score_reason)) score_reasons[p] = str(so.score_reason);
  }

  const check_me: CheckMe[] = arr(o.check_me)
    .map(obj)
    .filter((c): c is Record<string, unknown> => c !== null)
    .map((c) => {
      const why = cleanWhy(str(c.why));
      return {
        rank: num(c.rank) ?? Number.MAX_SAFE_INTEGER,
        position: position(c.position),
        quote: str(c.quote),
        why: why.text,
        could_change_winner:
          c.could_change_winner === true ||
          (typeof c.could_change_winner === "string" &&
            c.could_change_winner.trim().toLowerCase() === "true") ||
          why.saysTrue,
      };
    })
    .filter((c) => c.quote.trim() !== "" || c.why.trim() !== "")
    .sort((a, b) => a.rank - b.rank);

  const f = obj(o.flags) ?? {};
  const burdens = obj(o.burdens) ?? {};
  const dc = num(o.deciding_clash);

  return {
    deciding_clash: dc !== null && Number.isInteger(dc) && dc >= 1 && dc <= clashes.length ? dc : null,
    other_way_clash: str(o.other_way_clash),
    burdens: { prop: str(burdens.prop), opp: str(burdens.opp) },
    clashes,
    score_reasons,
    check_me,
    decision_text: str(o.decision_text),
    flags: {
      unclear: arr(f.unclear),
      urdu_skipped: arr(f.urdu_skipped),
      timing: arr(f.timing),
      label_changes: arr(f.label_changes),
      ignored_instructions: arr(f.ignored_instructions),
    },
  };
}

// One flag entry as plain words. A bare number is read as a speech position.
// Never shows raw JSON.
export function flagText(entry: unknown, nameFor: (position: number) => string): string {
  if (typeof entry === "string") return entry;
  const p = position(entry);
  if (p !== null) return nameFor(p);
  const o = obj(entry);
  if (!o) return "";
  const parts: string[] = [];
  const p2 = position(o.position);
  if (p2 !== null) parts.push(nameFor(p2));
  for (const [key, value] of Object.entries(o)) {
    if (key === "position") continue;
    if (typeof value === "string" && value.trim()) parts.push(value);
    else if (typeof value === "number") parts.push(String(value));
  }
  return parts.join(": ");
}
