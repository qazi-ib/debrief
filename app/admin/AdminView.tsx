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
  monthKey,
  monthLabel,
  num,
  readCoaches,
  readFailures,
  readRuns,
  rowMonthKey,
  rs,
  sortMonths,
  type CoachRow,
  type FailureRow,
  type Loaded,
  type RunRow,
} from "./adminData";

// Umair's wording (WORDING.md, "Empty pages"). {month} is the picked month.
const NO_COACHES = (month: string) => `No coaches signed up in ${month}.`;
const NO_COSTS = (month: string) => `No costs in ${month}.`;
const NO_FAILURES = (month: string) => `No failed or refused runs in ${month}.`;

// TODO: wording. Not in WORDING.md, so still placeholders.
const TITLE = "Admin";
const MONTH = "Month";
const LOADING = "Loading…";
const NO_LIMIT = "No limit";
const RATES_MISSING = "Rates missing";
const DELETED_ROUND = "Deleted round";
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

  // The picker: every month any view returned, newest first, plus this month.
  const months = useMemo(() => {
    const keys: string[] = [currentMonthKey()];
    if (coaches.ok === true) for (const c of coaches.rows) keys.push(monthKey(c.month));
    if (runs.ok === true) for (const r of runs.rows) keys.push(rowMonthKey(r.month, r.created_at));
    if (failures.ok === true)
      for (const f of failures.rows) keys.push(rowMonthKey(f.month, f.created_at));
    return sortMonths(keys);
  }, [coaches, runs, failures]);

  // Email for each coach, from any month of admin_coaches.
  const emailOf = useMemo(() => {
    const map = new Map<string, string>();
    if (coaches.ok === true)
      for (const c of coaches.rows) if (c.coach_id && c.email) map.set(c.coach_id, c.email);
    return map;
  }, [coaches]);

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

        <CoachesTable state={coaches} month={month} />
        <CostTable state={runs} month={month} emailOf={emailOf} />
        <FailuresTable state={failures} month={month} />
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

function CoachesTable({ state, month }: { state: State<CoachRow>; month: string }) {
  const rows =
    state.ok === true
      ? state.rows
          .filter((c) => monthKey(c.month) === month)
          .sort((a, b) => (a.email ?? "").localeCompare(b.email ?? ""))
      : [];
  return (
    <Section title="Coaches">
      <Status state={state} view="admin_coaches" />
      {state.ok === true &&
        (rows.length === 0 ? (
          <Empty text={NO_COACHES(monthLabel(month))} />
        ) : (
          <Table
            head={[
              { label: "Email" },
              { label: "Name" },
              { label: "Plan" },
              { label: "Signed up" },
              { label: "Rounds used", right: true },
              { label: "Limit", right: true },
              { label: "Cost (Rs)", right: true },
              { label: "Failures", right: true },
            ]}
          >
            {rows.map((c, i) => {
              const limit = num(c.limit);
              return (
                <tr key={`${c.coach_id ?? ""}-${i}`} className="border-b last:border-b-0">
                  <td className={cell}>{c.email ?? ""}</td>
                  <td className={cell}>{c.name ?? ""}</td>
                  <td className={cell}>{PLAN_WORDS[c.plan ?? ""] ?? c.plan ?? ""}</td>
                  <td className={cell}>{karachiDate(c.signed_up_at)}</td>
                  <td className={numCell}>{num(c.rounds_used) ?? 0}</td>
                  <td className={numCell}>{limit === null ? NO_LIMIT : limit}</td>
                  <td className={numCell}>{rs(num(c.cost_rs) ?? 0)}</td>
                  <td className={numCell}>{num(c.failures) ?? 0}</td>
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
  month,
  emailOf,
}: {
  state: State<RunRow>;
  month: string;
  emailOf: Map<string, string>;
}) {
  const inMonth =
    state.ok === true ? state.rows.filter((r) => rowMonthKey(r.month, r.created_at) === month) : [];
  const { lines, sum } = costByCoach(inMonth);
  const who = (id: string | null) => (id ? (emailOf.get(id) ?? id) : NO_COACH);
  lines.sort((a, b) => who(a.coachId).localeCompare(who(b.coachId)));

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
                <td className={cell}>{who(l.coachId)}</td>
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

function FailuresTable({ state, month }: { state: State<FailureRow>; month: string }) {
  const rows =
    state.ok === true
      ? state.rows
          .filter((f) => rowMonthKey(f.month, f.created_at) === month)
          .sort((a, b) => time(b.created_at) - time(a.created_at))
      : [];
  return (
    <Section title="Failures">
      <Status state={state} view="admin_failures" />
      {state.ok === true &&
        (rows.length === 0 ? (
          <Empty text={NO_FAILURES(monthLabel(month))} />
        ) : (
          <Table
            head={[
              { label: "When" },
              { label: "Coach" },
              { label: "Motion" },
              { label: "Step" },
              { label: "Status" },
              { label: "Reason" },
            ]}
          >
            {rows.map((f, i) => (
              <tr key={`${f.id ?? ""}-${i}`} className="border-b last:border-b-0">
                <td className={cell}>{karachiDateTime(f.created_at)}</td>
                <td className={cell}>{f.coach_email || NO_COACH}</td>
                <td className={wrapCell}>
                  {!f.round_id ? NO_ROUND : f.motion?.trim() ? f.motion : DELETED_ROUND}
                </td>
                <td className={cell}>{f.step ?? ""}</td>
                <td className={cell}>{f.status ?? ""}</td>
                <td className={wrapCell}>{f.reason ?? ""}</td>
              </tr>
            ))}
          </Table>
        ))}
    </Section>
  );
}

function time(value: string | null): number {
  const t = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
}
