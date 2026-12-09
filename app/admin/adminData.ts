// /admin: reading the three owner-only views and shaping them into tables.
// PLAN.md section 3 (Views) and section 5 item 7. Read-only: nothing here
// writes anything. Each view returns rows only when is_owner() is true.

import { supabase } from "@/lib/supabase";

const TZ = "Asia/Karachi";
const PAGE = 1000; // Supabase hands back at most 1,000 rows per request.

export type CoachRow = {
  coach_id: string | null;
  email: string | null;
  name: string | null;
  plan: string | null;
  is_owner: boolean | null;
  signed_up_at: string | null;
  month: unknown;
  limit: unknown;
  rounds_used: unknown;
  rounds_total: unknown;
  cost_rs: unknown;
  failures: unknown;
};

export type RunRow = {
  id: string | number | null;
  round_id: string | null;
  coach_id: string | null;
  step: string | null;
  service: string | null;
  model: string | null;
  status: string | null;
  created_at: string | null;
  month: unknown;
  cost_rs: unknown;
};

export type FailureRow = {
  id: string | number | null;
  created_at: string | null;
  month: unknown;
  step: string | null;
  service: string | null;
  status: string | null;
  reason: string | null;
  round_id: string | null;
  coach_id: string | null;
  coach_email: string | null;
  motion: string | null;
  round_status: string | null;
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

export function readCoaches() {
  return readAll<CoachRow>(
    "admin_coaches",
    "coach_id, email, name, plan, is_owner, signed_up_at, month, limit, rounds_used, rounds_total, cost_rs, failures",
    ["coach_id", "month"],
  );
}

export function readRuns() {
  return readAll<RunRow>(
    "ai_runs_costed",
    "id, round_id, coach_id, step, service, model, status, created_at, month, cost_rs",
    ["id"],
  );
}

export function readFailures() {
  return readAll<FailureRow>(
    "admin_failures",
    "id, created_at, month, step, service, status, reason, round_id, coach_id, coach_email, motion, round_status",
    ["id"],
  );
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
export function isAssemblyAI(service: string | null): boolean {
  return (service ?? "").toLowerCase().replace(/[^a-z]/g, "").includes("assemblyai");
}

// ---------- The cost table ----------

// A run that cost money: it worked, and its step is a paid call to
// AssemblyAI or a model (transcribe, judge or test). Every other row
// (decision, webhook, cleanup, website, or anything that failed or was
// refused) has no rate: it counts 0 and is never flagged.
const PAID_STEPS = ["transcribe", "judge", "test"];

export function costsMoney(run: RunRow): boolean {
  const status = (run.status ?? "").trim().toLowerCase();
  const step = (run.step ?? "").trim().toLowerCase();
  return status === "worked" && PAID_STEPS.includes(step);
}

export type CostLine = {
  coachId: string | null;
  transcription: number;
  model: number;
  total: number;
  ratesMissing: boolean;
};

export function costByCoach(runs: RunRow[]): { lines: CostLine[]; sum: CostLine } {
  const byCoach = new Map<string, CostLine>();
  const sum: CostLine = { coachId: null, transcription: 0, model: 0, total: 0, ratesMissing: false };
  for (const run of runs) {
    const key = run.coach_id ?? "";
    let line = byCoach.get(key);
    if (!line) {
      line = { coachId: run.coach_id, transcription: 0, model: 0, total: 0, ratesMissing: false };
      byCoach.set(key, line);
    }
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
