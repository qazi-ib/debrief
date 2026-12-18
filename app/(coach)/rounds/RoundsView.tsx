"use client";

// Your rounds: /rounds. PLAN.md section 5 item 4.
//
// Top: the plan meter, from the usage_this_month view (the caller's own row:
// used, limit, resets_on), and the coach's plan from their own coaches row.
// Free coaches get Upgrade, which calls upgrade_to_coach() (test mode, no
// payment). Below: every round, newest first, with its status, date, PDF and
// Delete. Delete goes through /api/decision; nothing here writes a table.

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { supabase } from "@/lib/supabase";
import { karachiDate, karachiDayMonth } from "@/lib/time";
import { sendDecision, type DecisionResult } from "@/lib/decision";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import Warning, { WarnIcon } from "@/components/ui/Warning";
import "./rounds.css";

// Umair's wording from WORDING.md ("Your rounds", "Delete confirm", "Empty
// pages") where it has a line. Strings marked TODO: wording are not in
// WORDING.md and are still placeholders.

// TODO: wording. WORDING.md gives only "Deleted"; the rest are placeholders.
const STATUS_WORDS: Record<string, string> = {
  draft: "Draft",
  transcribing: "Writing out the speeches",
  cuts_ready: "Check the cuts",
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
// How a card's status line looks (rounds.css): waiting on the coach, still
// working, or finished. Failed has its own amber look.
const NEEDS_YOU = ["ready", "needs_review", "cuts_ready"];
const CLOSED = ["approved", "rejected", "cancelled"];
function stateClass(status: string): string {
  if (NEEDS_YOU.includes(status)) return "round-state";
  if (CLOSED.includes(status)) return "round-state round-state-done";
  return "round-state round-state-wait";
}
// One-recording rounds wait here for the coach to check where each speech
// starts and ends.
const CHECK_CUTS = "Check the cuts";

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
    <div className="yr-page">
      <h1 className="page-title">Your rounds</h1>

      {/* Plan meter */}
      <section className="mt-6 mb-10 flex flex-col items-start gap-3" aria-label="Your plan">
        {meter.state === "loading" && (
          <Loading label="Loading your plan…" count={1} className="w-64" />
        )}
        {meter.state === "ok" && <p className="item-title">{meterText(meter)}</p>}
        {planError && (
          <Warning role="alert" boxed={false}>
            <p>{PLAN_ERROR}</p>
          </Warning>
        )}

        {plan.state === "ok" && plan.plan === "free" && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm(UPGRADE_CONFIRM)) onUpgrade();
            }}
            disabled={upgrading}
            className="btn btn-secondary"
          >
            {upgrading ? UPGRADING : UPGRADE}
          </button>
        )}
        {plan.state === "ok" && plan.plan === "coach" && <p className="text-fg-2">{COACH_PLAN}</p>}
        {upgradeError && (
          <Warning role="alert" boxed={false}>
            <p>{UPGRADE_FAILED}</p>
          </Warning>
        )}
      </section>

      {/* Rounds */}
      {rounds.state === "loading" && (
        <Loading label="Loading your rounds…" shape="blocks" count={3} className="rounds-grid" />
      )}

      {rounds.state === "error" && (
        <Warning role="alert">
          <div className="flex flex-col items-start gap-3">
            <p>{ROUNDS_ERROR}</p>
            <button type="button" onClick={reloadRounds} className="btn btn-secondary">
              Try again
            </button>
          </div>
        </Warning>
      )}

      {rounds.state === "ok" && rounds.rows.length === 0 && (
        <EmptyState action={{ href: "/new", label: EMPTY_LINK }}>{EMPTY}</EmptyState>
      )}

      {rounds.state === "ok" && rounds.rows.length > 0 && (
        <ul className="rounds-grid">
          {rounds.rows.map((row, i) => {
            const date = karachiDate(row.created_at);
            // Its place in the deal (rounds.css)
            const deal = { "--deal": i } as CSSProperties;

            if (row.status === "deleted") {
              return (
                <li key={row.id} className="round-gone yr-deal" style={deal}>
                  <p className="font-bold">{DELETED_ROUND}</p>
                  {date && <p className="hint">{date}</p>}
                </li>
              );
            }

            const busy = busyIds.includes(row.id);
            const failure = failures[row.id];
            const words = STATUS_WORDS[row.status] ?? row.status;
            const failed = row.status === "failed";

            return (
              <li
                key={row.id}
                className={`card round-card yr-deal ${failed ? "round-failed" : ""}`}
                style={deal}
              >
                <p className="round-status">
                  {failed ? (
                    <span className="round-state round-state-failed">
                      <WarnIcon className="round-warn-icon" />
                      {words}
                    </span>
                  ) : (
                    <span className={stateClass(row.status)}>{words}</span>
                  )}
                  {date && <span className="hint">{date}</span>}
                </p>
                <p className="round-motion">{row.motion?.trim() || NO_MOTION}</p>

                <div className="mt-auto flex flex-wrap items-start gap-3 pt-2">
                  {(row.status === "ready" || row.status === "needs_review") && (
                    <Link href={`/rounds/${row.id}/review`} className="btn btn-primary">
                      Review
                    </Link>
                  )}
                  {row.status === "cuts_ready" && (
                    <Link href={`/rounds/${row.id}/cuts`} className="btn btn-primary">
                      {CHECK_CUTS}
                    </Link>
                  )}
                  {row.status === "failed" && (
                    <Link href={`/rounds/${row.id}`} className="btn btn-secondary">
                      See what went wrong
                    </Link>
                  )}
                  {IN_PROGRESS.includes(row.status) && (
                    <Link
                      href={`/rounds/${row.id}`}
                      className="link inline-flex min-h-12 items-center px-1"
                    >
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
                  <Warning role="alert" className="yr-arrive">
                    <div className="flex flex-col items-start gap-2">
                      <p>{failure.message}</p>
                      {failure.kind === "signin" && (
                        <Link href="/signin" className="link">
                          Sign in
                        </Link>
                      )}
                      {failure.kind === "retry" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => doDelete(row.id)}
                          className="btn btn-secondary"
                        >
                          Try again
                        </button>
                      )}
                    </div>
                  </Warning>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
