"use client";

// The owner's three tables for one month: coaches, cost and failures.
// Read-only: it only reads the views admin_coaches, ai_runs_costed and
// admin_failures. If one view can't be read, its table says so and the
// others still show.

import { useEffect, useMemo, useState } from "react";
import Menu from "@/components/Menu";
import Board from "@/components/ui/Board";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import Warning, { WarnIcon } from "@/components/ui/Warning";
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

  return (
    <>
      <Menu />
      <Board>
        <div className="flex flex-col gap-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="page-title">{TITLE}</h1>
            <label className="flex flex-col gap-2">
              <span className="label">{MONTH}</span>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="field w-auto min-w-48"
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
        </div>
      </Board>
    </>
  );
}

// ---------- Pieces ----------

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}

// A table that scrolls sideways inside its own box, never the whole page.
function Table({
  head,
  children,
}: {
  head: { label: string; right?: boolean }[];
  children: React.ReactNode;
}) {
  return (
    <div className="card card-flat max-w-full overflow-x-auto p-2 sm:p-4">
      <table className="table">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h.label} className={h.right ? "num" : undefined}>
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

const cell = "whitespace-nowrap";
const numCell = `${cell} num`;
const wrapCell = "min-w-[14rem] max-w-[24rem] break-words";

function Status<T>({ state, view }: { state: State<T>; view: string }) {
  if (state.ok === "loading") return <Loading label={LOADING} />;
  if (state.ok === false) {
    return (
      <Warning>
        <p>{cantRead(view, state.message)}</p>
      </Warning>
    );
  }
  return null;
}

// "Rates missing", in amber with the warning triangle.
function RatesMissing() {
  return (
    <span className="warn inline-flex items-center gap-1 whitespace-nowrap">
      <WarnIcon className="h-4 w-4 shrink-0" />
      {RATES_MISSING}
    </span>
  );
}

function Empty({ text }: { text: string }) {
  return <EmptyState>{text}</EmptyState>;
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
      ? [...state.rows].sort((a, b) => (text(a.email) ?? "").localeCompare(text(b.email) ?? ""))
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
                <tr key={`${id}-${i}`}>
                  <td className={cell}>{text(c.email) ?? ""}</td>
                  <td className={cell}>{text(c.name) ?? ""}</td>
                  <td className={cell}>{plan ? (PLAN_WORDS[plan.toLowerCase()] ?? plan) : ""}</td>
                  <td className={cell}>{karachiDate(text(c.created_at))}</td>
                  <td className={numCell}>{num(c.rounds_this_month) ?? 0}</td>
                  <td className={numCell}>{num(c.rounds_all_time) ?? 0}</td>
                  <td className={numCell}>
                    {runs === null ? (
                      runsLoading ? (
                        LOADING
                      ) : (
                        NOT_KNOWN
                      )
                    ) : (
                      <>
                        {rs(line?.total ?? 0)}
                        {line?.ratesMissing && <RatesMissing />}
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

function CostTable({
  state,
  rows,
  month,
}: {
  state: State<RunRow>;
  rows: RunRow[];
  month: string;
}) {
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
              <tr key={l.coachId ?? ""}>
                <td className={cell}>{who(l)}</td>
                <td className={numCell}>{rs(l.transcription)}</td>
                <td className={numCell}>{rs(l.model)}</td>
                <td className={numCell}>{rs(l.total)}</td>
                <td className={cell}>{l.ratesMissing ? <RatesMissing /> : ""}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className={cell}>{ALL_COACHES}</td>
              <td className={numCell}>{rs(sum.transcription)}</td>
              <td className={numCell}>{rs(sum.model)}</td>
              <td className={numCell}>{rs(sum.total)}</td>
              <td className={cell}>{sum.ratesMissing ? <RatesMissing /> : ""}</td>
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
                <tr key={`${idKey(f.id)}-${i}`}>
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
