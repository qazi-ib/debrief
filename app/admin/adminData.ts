// /admin: reading the three owner-only views and shaping them into tables.
// PLAN.md section 3 (Views) and section 5 item 7. Read-only: nothing here
// writes anything. Each view returns rows only when is_owner() is true.

import { supabase } from "@/lib/supabase";

const TZ = "Asia/Karachi";
const PAGE = 1000; // Supabase hands back at most 1,000 rows per request.

// Columns as Wania's views have them (from information_schema). Any of them
// may come back empty, so every field is read with care.

export type CoachRow = {
  id: string | null;
  email: string | null;
  name: string | null;
  plan: string | null;
  is_owner: boolean | null;
  created_at: string | null;
  rounds_this_month: unknown;
  rounds_all_time: unknown;
};

export type RunRow = {
  id: string | number | null;
  created_at: string | null;
  month: unknown;
  round_id: string | null;
  coach_id: string | null;
  coach_email: string | null;
  step: string | null;
  service: string | null;
  model: string | null;
  status: string | null;
  cost_rs: unknown;
};

export type FailureRow = {
  id: string | number | null;
  created_at: string | null;
  month: unknown;
  round_id: string | null;
  coach_id: string | null;
  coach_email: string | null;
  step: string | null;
  service: string | null;
  status: string | null;
  reason: string | null;
};

export type Loaded<T> = { ok: true; rows: T[] } | { ok: false; message: string };

// Reads every row of a view, 1,000 at a time, so nothing is cut off.
async function readAll<T>(
  view: string,
  columns: string,
  orderBy: string[],
): Promise<Loaded<T>> {
  const rows: T[] = [];
  try {
    for (let from = 0; ; from += PAGE) {
      let query = supabase.from(view).select(columns);
      for (const col of orderBy) query = query.order(col, { ascending: true });
      const { data, error } = await query.range(from, from + PAGE - 1);
      if (error) return { ok: false, message: error.message || "unknown error" };
      const page = Array.isArray(data) ? (data as T[]) : [];
      rows.push(...page);
      if (page.length < PAGE) return { ok: true, rows };
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : "unknown error" };
  }
}

// admin_coaches has no month: it is one row per coach.
export function readCoaches() {
  return readAll<CoachRow>(
    "admin_coaches",
    "id, email, name, plan, is_owner, created_at, rounds_this_month, rounds_all_time",
    ["id"],
  );
}

export function readRuns() {
  return readAll<RunRow>(
    "ai_runs_costed",
    "id, created_at, month, round_id, coach_id, coach_email, step, service, model, status, cost_rs",
    ["id"],
  );
}

export function readFailures() {
  return readAll<FailureRow>(
    "admin_failures",
    "id, created_at, month, round_id, coach_id, coach_email, step, service, status, reason",
    ["id"],
  );
}

// A coach id as a plain key ("" when there is none), so ids match whether
// a view sends them as text or not.
export function idKey(value: unknown): string {
  return value === null || value === undefined ? "" : String(value).trim();
}

// Non-empty text, or null.
export function text(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s === "" ? null : s;
}

// ---------- Months ----------
//
// We don't know whether a view's month is a date ("2026-12-01"), a time
// ("2026-12-01T00:00:00+00:00") or text ("2026-12"), and two views may differ.
// Every form is turned into one key, "2026-12", and rows match when their
// keys match. A time that carries a time zone is read in Pakistan time.

const NO_MONTH = "none";

function karachiKey(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  return `${y}-${m}`;
}

export function monthKey(value: unknown): string {
  if (value === null || value === undefined) return NO_MONTH;
  const s = String(value).trim();
  if (s === "") return NO_MONTH;
  // A time with a zone ("...Z" or "...+05:00"): read it in Pakistan time.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}.*(Z|[+-]\d{2}(:?\d{2})?)$/.test(s)) {
    const d = new Date(s.replace(" ", "T"));
    if (!Number.isNaN(d.getTime())) return karachiKey(d);
  }
  // "2026-12", "2026-12-01", "2026-12-01T00:00:00", "2026/12".
  const m = /^(\d{4})[-/](\d{1,2})(?!\d)/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  return s; // Something else: kept as it is, so it still shows up.
}

// A run's month: the view's month, or else the month it happened.
export function rowMonthKey(month: unknown, createdAt: string | null): string {
  const k = monthKey(month);
  if (k !== NO_MONTH || !createdAt) return k;
  const d = new Date(createdAt);
  return Number.isNaN(d.getTime()) ? NO_MONTH : karachiKey(d);
}

export function currentMonthKey(): string {
  return karachiKey(new Date());
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-12" -> "Dec 2026".
export function monthLabel(key: string): string {
  if (key === NO_MONTH) return "No month given"; // TODO: wording (not in WORDING.md)
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return key;
  const i = Number(m[2]) - 1;
  return i >= 0 && i < 12 ? `${MONTHS[i]} ${m[1]}` : key;
}

// Newest first. Keys that aren't a month go last.
export function sortMonths(keys: Iterable<string>): string[] {
  const all = Array.from(new Set(keys));
  const real = all.filter((k) => /^\d{4}-\d{2}$/.test(k)).sort().reverse();
  const odd = all.filter((k) => !/^\d{4}-\d{2}$/.test(k)).sort();
  return [...real, ...odd];
}

// ---------- Numbers ----------

// A number from a view: a number, or a number sent as text. Else null.
export function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

const RS = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// 1234.5 -> "1,234.50"
export function rs(value: number): string {
  return RS.format(value);
}

// "AssemblyAI", "assembly ai", "Assembly-AI", "ASSEMBLYAI" all count.
export function isAssemblyAI(service: unknown): boolean {
  return (text(service) ?? "").toLowerCase().replace(/[^a-z]/g, "").includes("assemblyai");
}

// ---------- The cost table ----------

// A run that cost money: it worked, and its step is a paid call to
// AssemblyAI or a model (transcribe, judge or test). Every other row
// (decision, webhook, cleanup, website, or anything that failed or was
// refused) has no rate: it counts 0 and is never flagged.
const PAID_STEPS = ["transcribe", "judge", "test"];

export function costsMoney(run: RunRow): boolean {
  const status = (text(run.status) ?? "").toLowerCase();
  const step = (text(run.step) ?? "").toLowerCase();
  return status === "worked" && PAID_STEPS.includes(step);
}

export type CostLine = {
  coachId: string | null;
  coachEmail: string | null;
  transcription: number;
  model: number;
  total: number;
  ratesMissing: boolean;
};

function emptyLine(coachId: string | null): CostLine {
  return { coachId, coachEmail: null, transcription: 0, model: 0, total: 0, ratesMissing: false };
}

export function costByCoach(runs: RunRow[]): { lines: CostLine[]; sum: CostLine } {
  const byCoach = new Map<string, CostLine>();
  const sum = emptyLine(null);
  for (const run of runs) {
    const key = idKey(run.coach_id);
    let line = byCoach.get(key);
    if (!line) {
      line = emptyLine(key === "" ? null : key);
      byCoach.set(key, line);
    }
    if (!line.coachEmail) line.coachEmail = text(run.coach_email);
    // Only a paid run (see costsMoney) counts. Every other row is 0 and is
    // never flagged.
    const paid = costsMoney(run);
    const cost = paid ? num(run.cost_rs) : 0;
    if (cost === null) {
      line.ratesMissing = true;
      sum.ratesMissing = true;
    }
    const c = cost ?? 0;
    if (isAssemblyAI(run.service)) {
      line.transcription += c;
      sum.transcription += c;
    } else {
      line.model += c;
      sum.model += c;
    }
    line.total += c;
    sum.total += c;
  }
  return { lines: Array.from(byCoach.values()), sum };
}

// Failed or refused runs per coach id, for the rows given.
export function failuresByCoach(rows: FailureRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const f of rows) {
    const key = idKey(f.coach_id);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}
