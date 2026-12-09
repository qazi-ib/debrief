"use client";

// Your rounds: /rounds. PLAN.md section 5 item 4.
//
// Top: the plan meter, from the usage_this_month view (the caller's own row:
// used, limit, resets_on), and the coach's plan from their own coaches row.
// Free coaches get Upgrade, which calls upgrade_to_coach() (test mode, no
// payment). Below: every round, newest first, with its status, date, PDF and
// Delete. Delete goes through /api/decision; nothing here writes a table.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { karachiDate, karachiDayMonth } from "@/lib/time";
import { sendDecision, type DecisionResult } from "@/lib/decision";
import DownloadPdfButton from "@/components/DownloadPdfButton";

// Umair's wording from WORDING.md ("Your rounds", "Delete confirm", "Empty
// pages") where it has a line. Strings marked TODO: wording are not in
// WORDING.md and are still placeholders.

// TODO: wording. WORDING.md gives only "Deleted"; the rest are placeholders.
const STATUS_WORDS: Record<string, string> = {
  draft: "Draft",
  transcribing: "Writing out the speeches",
  judging: "Judging",
  ready: "Ready to review",
  needs_review: "Needs full review",
  approved: "Approved",
  rejected: "Rejected",
  failed: "Failed",
  cancelled: "Cancelled",
  deleted: "Deleted",
};

// PLAN.md section 3: these can go to deleted.
const DELETABLE = ["ready", "needs_review", "approved", "rejected", "failed", "cancelled"];
// Still on their way: the round page shows progress (and the 10-minute rule).
const IN_PROGRESS = ["draft", "transcribing", "judging"];

const UPGRADE = "Upgrade to Coach";
// The browser's own confirm boxes show their own OK and Cancel buttons.
const UPGRADE_CONFIRM =
  "Move to the Coach plan: 12 rounds a month. This is test mode, so no payment is taken.";
const COACH_PLAN = "You're on the Coach plan.";
const EMPTY = "No rounds yet. Start a new round, or download our test debate to try Debrief.";
const EMPTY_LINK = "New round";
const DELETED_ROUND = "Deleted";
const DELETE_CONFIRM =
  "Delete this round? This removes its motion, team and speaker names, transcripts, scores, feedback and decision, and its audio if we still have it. You can't download its PDF again, but any PDF you already downloaded stays on your device. This can't be undone, and the round still counts towards your plan.";

// TODO: wording. Not in WORDING.md.
const PLAN_ERROR = "Couldn't load your plan.";
const NO_LIMIT = "No limit";
const UPGRADING = "Upgrading…";
const UPGRADE_FAILED = "Couldn't upgrade. Nothing was charged. Try again.";
const ROUNDS_ERROR = "Couldn't load your rounds. Check your internet and try again.";
const NO_MOTION = "No motion written";

type Meter =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ok"; used: number; limit: number | null; resetsOn: string | null };

type Plan = { state: "loading" } | { state: "error" } | { state: "ok"; plan: string };

type RoundRow = { id: string; motion: string | null; status: string; created_at: string | null };

type Rounds = { state: "loading" } | { state: "error" } | { state: "ok"; rows: RoundRow[] };

type Failure = Exclude<DecisionResult, { ok: true }>;

// A count from the view: a number, or a number sent as text.
function count(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

async function fetchMeter(): Promise<Meter> {
  try {
    const { data, error } = await supabase
      .from("usage_this_month")
      .select("used, limit, resets_on")
      .maybeSingle();
    if (error || !data) return { state: "error" };
    const row = data as Record<string, unknown>;
    const limit = row.limit === null || row.limit === undefined ? null : count(row.limit);
    const used = count(row.used) ?? (limit === null ? 0 : null);
    // A limit that is there but not a number, or no usable "used": can't show it.
    if (used === null || (row.limit !== null && row.limit !== undefined && limit === null)) {
      return { state: "error" };
    }
    const resetsOn = typeof row.resets_on === "string" ? row.resets_on : null;
    return { state: "ok", used, limit, resetsOn };
  } catch {
    return { state: "error" };
  }
}

async function fetchPlan(): Promise<Plan> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const userId = auth.session?.user.id;
    if (!userId) return { state: "error" };
    const { data, error } = await supabase
      .from("coaches")
      .select("plan")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data || typeof (data as { plan?: unknown }).plan !== "string") {
      return { state: "error" };
    }
    return { state: "ok", plan: (data as { plan: string }).plan };
  } catch {
    return { state: "error" };
  }
}

async function fetchRounds(): Promise<Rounds> {
  try {
    const { data, error } = await supabase
      .from("rounds")
      .select("id, motion, status, created_at")
      .order("created_at", { ascending: false });
    if (error || !Array.isArray(data)) return { state: "error" };
    return { state: "ok", rows: data as RoundRow[] };
  } catch {
    return { state: "error" };
  }
}

function meterText(m: Extract<Meter, { state: "ok" }>): string {
  if (m.limit === null) return NO_LIMIT;
  const back = karachiDayMonth(m.resetsOn);
  return back ? `${m.used} of ${m.limit} used, back on ${back}.` : `${m.used} of ${m.limit} used.`;
}

export default function RoundsView() {
  const [meter, setMeter] = useState<Meter>({ state: "loading" });
  const [plan, setPlan] = useState<Plan>({ state: "loading" });
  const [rounds, setRounds] = useState<Rounds>({ state: "loading" });

  const [upgrading, setUpgrading] = useState(false);
  const [upgradeError, setUpgradeError] = useState(false);
  const upgradingRef = useRef(false);

  // Delete, per round: which are busy, and the last failure for each.
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const [failures, setFailures] = useState<Record<string, Failure>>({});
  const busyRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    fetchMeter().then((m) => alive && setMeter(m));
    fetchPlan().then((p) => alive && setPlan(p));
    fetchRounds().then((r) => alive && setRounds(r));
    return () => {
      alive = false;
    };
  }, []);

  async function reloadRounds() {
    setRounds({ state: "loading" });
    setRounds(await fetchRounds());
  }

  async function onUpgrade() {
    if (upgradingRef.current) return;
    upgradingRef.current = true;
    setUpgrading(true);
    setUpgradeError(false);
    try {
      const { error } = await supabase.rpc("upgrade_to_coach");
      if (error) setUpgradeError(true);
      // Read both again either way, so the page shows what is true now.
      const [m, p] = await Promise.all([fetchMeter(), fetchPlan()]);
      setMeter(m);
      setPlan(p);
    } catch {
      setUpgradeError(true);
    } finally {
      upgradingRef.current = false;
      setUpgrading(false);
    }
  }

  async function doDelete(id: string) {
    if (busyRef.current.has(id)) return;
    busyRef.current.add(id);
    setBusyIds((prev) => [...prev, id]);
    setFailures((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const r = await sendDecision(id, "delete");
      if (!r.ok) {
        setFailures((prev) => ({ ...prev, [id]: r }));
        return;
      }
      const fresh = await fetchRounds();
      if (fresh.state === "ok") {
        setRounds(fresh);
      } else {
        // n8n said yes; show it as deleted even if the list can't be read again.
        setRounds((prev) =>
          prev.state === "ok"
            ? { state: "ok", rows: prev.rows.map((row) => (row.id === id ? { ...row, status: "deleted" } : row)) }
            : prev,
        );
      }
    } finally {
      busyRef.current.delete(id);
      setBusyIds((prev) => prev.filter((x) => x !== id));
    }
  }

  function onDelete(id: string) {
    if (busyRef.current.has(id)) return;
    if (window.confirm(DELETE_CONFIRM)) doDelete(id);
  }

  const planError = meter.state === "error" || plan.state === "error";

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold tracking-tight">Your rounds</h1>

      {/* Plan meter */}
      <section className="card mb-6">
        {meter.state === "loading" && <p className="text-neutral-600">Loading your plan…</p>}
        {meter.state === "ok" && <p className="text-lg font-semibold">{meterText(meter)}</p>}
        {planError && <p role="alert">{PLAN_ERROR}</p>}

        {plan.state === "ok" && plan.plan === "free" && (
          <div className="mt-3 flex flex-col items-start gap-1">
            <button
              type="button"
              onClick={() => {
                if (window.confirm(UPGRADE_CONFIRM)) onUpgrade();
              }}
              disabled={upgrading}
              className="btn btn-primary"
            >
              {upgrading ? UPGRADING : UPGRADE}
            </button>
          </div>
        )}
        {plan.state === "ok" && plan.plan === "coach" && <p className="mt-2">{COACH_PLAN}</p>}
        {upgradeError && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {UPGRADE_FAILED}
          </p>
        )}
      </section>

      {/* Rounds */}
      {rounds.state === "loading" && <p className="text-neutral-600">Loading your rounds…</p>}

      {rounds.state === "error" && (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p>{ROUNDS_ERROR}</p>
          <button type="button" onClick={reloadRounds} className="btn btn-secondary">
            Try again
          </button>
        </div>
      )}

      {rounds.state === "ok" && rounds.rows.length === 0 && (
        <div className="card flex flex-col items-start gap-4">
          <p>{EMPTY}</p>
          <Link href="/new" className="btn btn-primary">
            {EMPTY_LINK}
          </Link>
        </div>
      )}

      {rounds.state === "ok" && rounds.rows.length > 0 && (
        <ul className="flex flex-col gap-3">
          {rounds.rows.map((row) => {
            const date = karachiDate(row.created_at);

            if (row.status === "deleted") {
              return (
                <li key={row.id} className="card text-neutral-500">
                  <p>{DELETED_ROUND}</p>
                  {date && <p className="text-sm">{date}</p>}
                </li>
              );
            }

            const busy = busyIds.includes(row.id);
            const failure = failures[row.id];
            const words = STATUS_WORDS[row.status] ?? row.status;

            return (
              <li key={row.id} className="card">
                <p className="font-semibold break-words">{row.motion?.trim() || NO_MOTION}</p>
                <p className="mt-1 text-sm text-neutral-600">
                  {date ? `${date} · ` : ""}
                  {words}
                </p>

                <div className="mt-3 flex flex-wrap items-start gap-3">
                  {(row.status === "ready" || row.status === "needs_review") && (
                    <Link
                      href={`/rounds/${row.id}/review`}
                      className="btn btn-primary"
                    >
                      Review
                    </Link>
                  )}
                  {row.status === "failed" && (
                    <Link href={`/rounds/${row.id}`} className="btn btn-secondary">
                      See what went wrong
                    </Link>
                  )}
                  {IN_PROGRESS.includes(row.status) && (
                    <Link href={`/rounds/${row.id}`} className="link px-1 py-3">
                      See progress
                    </Link>
                  )}
                  <DownloadPdfButton roundId={row.id} status={row.status} />
                  {DELETABLE.includes(row.status) && (
                    <button
                      type="button"
                      onClick={() => onDelete(row.id)}
                      disabled={busy}
                      className="btn btn-danger"
                    >
                      {busy ? "Deleting…" : "Delete"}
                    </button>
                  )}
                </div>

                {failure && (
                  <div role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-red-800">
                    <p>{failure.message}</p>
                    {failure.kind === "signin" && (
                      <Link href="/signin" className="link mt-2 inline-block">
                        Sign in
                      </Link>
                    )}
                    {failure.kind === "retry" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => doDelete(row.id)}
                        className="btn btn-secondary mt-2"
                      >
                        Try again
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
