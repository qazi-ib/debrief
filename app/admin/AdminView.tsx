"use client";

// The owner's three tables for one month: coaches, cost and failures.
// Read-only: it only reads the views admin_coaches, ai_runs_costed and
// admin_failures. If one view can't be read, its table says so and the
// others still show.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { karachiDate, karachiDateTime } from "@/lib/time";
import {
  costByCoach,
  currentMonthKey,
  failuresByCoach,
  idKey,
  monthLabel,
  num,
  readCoaches,
  readFailures,
  readRuns,
  rowMonthKey,
  rs,
  sortMonths,
  text,
  type CoachRow,
  type FailureRow,
  type Loaded,
  type RunRow,
} from "./adminData";

// Umair's wording (WORDING.md, "Empty pages"). {month} is the picked month.
const NO_COSTS = (month: string) => `No costs in ${month}.`;
const NO_FAILURES = (month: string) => `No failed or refused runs in ${month}.`;

// TODO: wording. Not in WORDING.md, so still placeholders.
const TITLE = "Admin";
const MONTH = "Month";
const LOADING = "Loading…";
const NO_COACHES = "No coaches have signed up yet.";
const NOT_KNOWN = "Not known";
const RATES_MISSING = "Rates missing";
const NO_ROUND = "No round";
const NO_COACH = "No coach linked";
const ALL_COACHES = "All coaches";
const cantRead = (view: string, why: string) =>
  `Couldn't read ${view}, so this table can't be shown. Supabase said: ${why}`;

const PLAN_WORDS: Record<string, string> = { free: "Free", coach: "Coach", owner: "Owner" };

type State<T> = { ok: "loading" } | Loaded<T>;

export default function AdminView() {
  const router = useRouter();
  const [coaches, setCoaches] = useState<State<CoachRow>>({ ok: "loading" });
  const [runs, setRuns] = useState<State<RunRow>>({ ok: "loading" });
  const [failures, setFailures] = useState<State<FailureRow>>({ ok: "loading" });
  const [month, setMonth] = useState<string>(() => currentMonthKey());

  useEffect(() => {
    let alive = true;
    readCoaches().then((r) => alive && setCoaches(r));
    readRuns().then((r) => alive && setRuns(r));
    readFailures().then((r) => alive && setFailures(r));
    return () => {
      alive = false;
    };
  }, []);

  // The picker: every month in ai_runs_costed and admin_failures, newest
  // first, plus this month (picked when the page opens).
  const months = useMemo(() => {
    const keys: string[] = [currentMonthKey()];
    if (runs.ok === true) for (const r of runs.rows) keys.push(rowMonthKey(r.month, r.created_at));
    if (failures.ok === true)
      for (const f of failures.rows) keys.push(rowMonthKey(f.month, f.created_at));
    return sortMonths(keys);
  }, [runs, failures]);

  // The picked month's runs and failures, shared by the tables.
  const monthRuns = useMemo(
    () =>
      runs.ok === true ? runs.rows.filter((r) => rowMonthKey(r.month, r.created_at) === month) : [],
    [runs, month],
  );
  const monthFailures = useMemo(
    () =>
      failures.ok === true
        ? failures.rows.filter((f) => rowMonthKey(f.month, f.created_at) === month)
        : [],
    [failures, month],
  );

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/signin");
  }

  return (
    <>
      <header className="border-b border-neutral-200 bg-white">
        <nav className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm">
          <span className="text-base font-bold tracking-tight">Debrief</span>
          <Link href="/rounds" className="link">
            Your rounds
          </Link>
          <button type="button" onClick={signOut} className="link ml-auto text-neutral-700">
            Sign out
          </button>
        </nav>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-5xl space-y-8 px-4 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">{TITLE}</h1>
          <label className="flex items-center gap-2">
            <span>{MONTH}</span>
            <select
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="field w-auto"
            >
              {months.map((k) => (
                <option key={k} value={k}>
                  {monthLabel(k)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <CoachesTable
          state={coaches}
          month={month}
          runs={runs.ok === true ? monthRuns : null}
          failures={failures.ok === true ? monthFailures : null}
          runsLoading={runs.ok === "loading"}
          failuresLoading={failures.ok === "loading"}
        />
        <CostTable state={runs} rows={monthRuns} month={month} />
        <FailuresTable state={failures} rows={monthFailures} month={month} />
      </main>
    </>
  );
}

// ---------- Pieces ----------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

// A table that scrolls sideways inside its own box, never the whole page.
function Table({ head, children }: { head: { label: string; right?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="max-w-full overflow-x-auto rounded-xl border border-neutral-200 bg-white">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b bg-neutral-50 text-left">
            {head.map((h) => (
              <th
                key={h.label}
                className={`whitespace-nowrap px-2 py-2 font-semibold ${h.right ? "text-right" : ""}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const cell = "whitespace-nowrap px-2 py-2 align-top";
const numCell = `${cell} text-right tabular-nums`;
const wrapCell = "min-w-[14rem] max-w-[24rem] px-2 py-2 align-top break-words";

function Status<T>({ state, view }: { state: State<T>; view: string }) {
  if (state.ok === "loading") return <p className="text-neutral-600">{LOADING}</p>;
  if (state.ok === false) {
    return <p className="break-words rounded-lg bg-red-50 p-3 text-red-800">{cantRead(view, state.message)}</p>;
  }
  return null;
}

function Empty({ text }: { text: string }) {
  return <p className="card text-neutral-600">{text}</p>;
}

// ---------- 1. Coaches ----------
//
// admin_coaches has no month, so every coach shows whatever month is picked.
// Cost and failures are the picked month's, matched on coach id.

function CoachesTable({
  state,
  month,
  runs,
  failures,
  runsLoading,
  failuresLoading,
}: {
  state: State<CoachRow>;
  month: string;
  runs: RunRow[] | null; // null: ai_runs_costed couldn't be read (or is loading)
  failures: FailureRow[] | null; // null: admin_failures couldn't be read (or is loading)
  runsLoading: boolean;
  failuresLoading: boolean;
}) {
  const rows =
    state.ok === true
      ? [...state.rows].sort((a, b) =>
          (text(a.email) ?? "").localeCompare(text(b.email) ?? ""),
        )
      : [];
  const costs = new Map(
    runs ? costByCoach(runs).lines.map((l) => [idKey(l.coachId), l] as const) : [],
  );
  const fails = failures ? failuresByCoach(failures) : new Map<string, number>();
  const label = monthLabel(month);

  return (
    <Section title="Coaches">
      <Status state={state} view="admin_coaches" />
      {state.ok === true &&
        (rows.length === 0 ? (
          <Empty text={NO_COACHES} />
        ) : (
          <Table
            head={[
              { label: "Email" },
              { label: "Name" },
              { label: "Plan" },
              { label: "Signed up" },
              { label: "Rounds this month", right: true },
              { label: "Rounds all time", right: true },
              { label: `Cost in ${label} (Rs)`, right: true },
              { label: `Failures in ${label}`, right: true },
            ]}
          >
            {rows.map((c, i) => {
              const id = idKey(c.id);
              const line = id ? costs.get(id) : undefined;
              const plan = text(c.plan);
              return (
                <tr key={`${id}-${i}`} className="border-b last:border-b-0">
                  <td className={cell}>{text(c.email) ?? ""}</td>
                  <td className={cell}>{text(c.name) ?? ""}</td>
                  <td className={cell}>{plan ? (PLAN_WORDS[plan.toLowerCase()] ?? plan) : ""}</td>
                  <td className={cell}>{karachiDate(text(c.created_at))}</td>
                  <td className={numCell}>{num(c.rounds_this_month) ?? 0}</td>
                  <td className={numCell}>{num(c.rounds_all_time) ?? 0}</td>
                  <td className={numCell}>
                    {runs === null ? (
                      runsLoading ? LOADING : NOT_KNOWN
                    ) : (
                      <>
                        {rs(line?.total ?? 0)}
                        {line?.ratesMissing && (
                          <span className="block text-xs text-amber-800">{RATES_MISSING}</span>
                        )}
                      </>
                    )}
                  </td>
                  <td className={numCell}>
                    {failures === null
                      ? failuresLoading
                        ? LOADING
                        : NOT_KNOWN
                      : id
                        ? (fails.get(id) ?? 0)
                        : 0}
                  </td>
                </tr>
              );
            })}
          </Table>
        ))}
    </Section>
  );
}

// ---------- 2. Cost ----------

function CostTable({ state, rows, month }: { state: State<RunRow>; rows: RunRow[]; month: string }) {
  const { lines, sum } = costByCoach(rows);
  const who = (l: { coachId: string | null; coachEmail: string | null }) =>
    l.coachEmail ?? l.coachId ?? NO_COACH;
  lines.sort((a, b) => who(a).localeCompare(who(b)));

  return (
    <Section title="Cost">
      <Status state={state} view="ai_runs_costed" />
      {state.ok === true &&
        (lines.length === 0 ? (
          <Empty text={NO_COSTS(monthLabel(month))} />
        ) : (
          <Table
            head={[
              { label: "Coach" },
              { label: "Transcription (Rs)", right: true },
              { label: "Model (Rs)", right: true },
              { label: "Total (Rs)", right: true },
              { label: "" },
            ]}
          >
            {lines.map((l) => (
              <tr key={l.coachId ?? ""} className="border-b">
                <td className={cell}>{who(l)}</td>
                <td className={numCell}>{rs(l.transcription)}</td>
                <td className={numCell}>{rs(l.model)}</td>
                <td className={numCell}>{rs(l.total)}</td>
                <td className={`${cell} text-amber-800`}>
                  {l.ratesMissing ? RATES_MISSING : ""}
                </td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className={cell}>{ALL_COACHES}</td>
              <td className={numCell}>{rs(sum.transcription)}</td>
              <td className={numCell}>{rs(sum.model)}</td>
              <td className={numCell}>{rs(sum.total)}</td>
              <td className={`${cell} text-amber-800`}>
                {sum.ratesMissing ? RATES_MISSING : ""}
              </td>
            </tr>
          </Table>
        ))}
    </Section>
  );
}

// ---------- 3. Failures ----------

function FailuresTable({
  state,
  rows,
  month,
}: {
  state: State<FailureRow>;
  rows: FailureRow[];
  month: string;
}) {
  const sorted = [...rows].sort((a, b) => time(b.created_at) - time(a.created_at));
  return (
    <Section title="Failures">
      <Status state={state} view="admin_failures" />
      {state.ok === true &&
        (sorted.length === 0 ? (
          <Empty text={NO_FAILURES(monthLabel(month))} />
        ) : (
          <Table
            head={[
              { label: "When" },
              { label: "Coach" },
              { label: "Round" },
              { label: "Step" },
              { label: "Status" },
              { label: "Reason" },
            ]}
          >
            {sorted.map((f, i) => {
              const round = text(f.round_id);
              return (
                <tr key={`${idKey(f.id)}-${i}`} className="border-b last:border-b-0">
                  <td className={cell}>{karachiDateTime(text(f.created_at))}</td>
                  <td className={cell}>{text(f.coach_email) ?? NO_COACH}</td>
                  <td className={`${cell} font-mono`}>{round ? round.slice(0, 8) : NO_ROUND}</td>
                  <td className={cell}>{text(f.step) ?? ""}</td>
                  <td className={cell}>{text(f.status) ?? ""}</td>
                  <td className={wrapCell}>{text(f.reason) ?? ""}</td>
                </tr>
              );
            })}
          </Table>
        ))}
    </Section>
  );
}

function time(value: unknown): number {
  const s = text(value);
  const t = s ? new Date(s).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
}
