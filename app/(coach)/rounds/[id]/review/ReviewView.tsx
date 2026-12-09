"use client";

// The review page: /rounds/[id]/review. PLAN.md section 5 item 2, built to
// section 3's "Judge output" and "Scores, and the style-gap check".
//
// A coach may write only content, strategy and final_feedback on speeches,
// and only final_decision and final_team_feedback on rounds, and only while
// the round is ready or needs_review. Everything else goes through
// /api/decision.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { codeFor, speechName } from "@/lib/positions";
import {
  flagText,
  isEmptyOutput,
  readJudgeOutput,
  side,
  type Side,
} from "@/lib/judgeOutput";
import {
  IMPOSSIBLE_GAP,
  formatNumber,
  scoreError,
  scoreText,
  styleGap,
  teamSums,
  type ScoreKind,
} from "@/lib/scores";
import { feedbackToSave, fixesPerSpeaker, readFeedback, type Feedback } from "@/lib/feedback";
import { sendDecision, type DecisionResult } from "@/lib/decision";

// Umair's wording from WORDING.md ("Review page") where it has a line.
// Strings marked TODO: wording are not in WORDING.md and are still placeholders.

const EDITABLE = ["ready", "needs_review"];

// TODO: wording. Not in WORDING.md.
const STATUS_WORDS: Record<string, string> = {
  draft: "not judged yet",
  transcribing: "still being turned into text",
  judging: "still being judged",
  approved: "approved",
  rejected: "rejected",
  failed: "stopped because something went wrong",
  cancelled: "cancelled",
  deleted: "deleted",
};

const SAVE_FAILED = "This didn't save. What you typed is still here. Try again.";
// The browser's own confirm boxes show their own OK and Cancel buttons.
const REJECT_CONFIRM =
  "Reject this draft? Its audio will be deleted. The round still counts towards your plan.";
const DELETE_CONFIRM =
  "Delete this round? This removes its motion, team and speaker names, transcripts, scores, feedback and decision, and its audio if we still have it. You can't download its PDF again, but any PDF you already downloaded stays on your device. This can't be undone, and the round still counts towards your plan.";
const REVIEW_TITLE = "Needs full review";
const REVIEW_INTRO = "Check these before you approve:";
const TICK = "My style scores cover this.";
const TICK_AGAIN = "You changed a score or the call. Tick again if your style scores still cover the gap.";
const REPLIES_HALF = "Replies count half.";
const NOTHING_TO_CHECK = "Nothing flagged for you to check.";
const WRITE_DECISION = "Write a decision to approve.";
const GAP_IMPOSSIBLE_SHORT =
  "The gap is 28 or more, so no style scores can cover it. Change the call or a score.";
const behind = (other: string, called: string, gap: string) =>
  `${other} leads by ${gap} on content and strategy. For ${called} to win, your style scores must put ${called} more than ${gap} ahead of ${other}.`;
const level = (prop: string, opp: string, called: string, other: string) =>
  `${prop} and ${opp} are level on content and strategy. For ${called} to win, your style scores must put ${called} ahead of ${other}.`;
const impossibleGap = (other: string, gap: string) =>
  `${other} leads by ${gap} on content and strategy. Style can move a team by at most 28 points, so no style scores can cover this. Change the call or a score to approve.`;
const needTick = (called: string) =>
  `${called} isn't ahead on content and strategy. Tick "My style scores cover this" to approve.`;
const changedCall = (called: string, other: string) =>
  `You changed the call to ${called}. The decision text argued for ${other}, so it has been cleared. Write a new decision. The AI's version is beside the box.`;
const toldJudge = (n: number, code: string) =>
  `Speech ${n} (${code}) told the judge how to decide. Debrief ignored it. Check the call.`;
const sumLine = (team: string, sum: string) => `${team}: content and strategy ${sum}`;

// TODO: wording. Not in WORDING.md.
const FIX_SCORES = "Fix the scores marked in red first.";
const INCOMPLETE = "This draft is incomplete. Try again later.";

type RoundRow = {
  status: string;
  ai_call: string | null;
  ai_confidence: string | null;
  ai_output: unknown;
  needs_full_review: boolean | null;
  review_reason: string | null;
  final_call: string | null;
  final_decision: string | null;
  final_team_feedback: unknown;
  settings: unknown;
  motion: string | null;
  prop_team: string | null;
  opp_team: string | null;
};

type SpeechRow = {
  id: string;
  position: number;
  speaker_name: string | null;
  content: number | null;
  strategy: number | null;
  final_feedback: unknown;
};

type Loaded =
  | { state: "ok"; round: RoundRow; speeches: SpeechRow[] }
  | { state: "notfound" }
  | { state: "error" };

type RetryAction = "change_call" | "approve" | "reject" | "delete";

type Notice = {
  tone: "ok" | "error";
  text: string;
  kind?: "signin" | "retry";
  // Which action Try again repeats. Looked up at tap time, so a retry always
  // saves what is typed now, not what was typed before.
  retry?: RetryAction;
};

async function fetchRound(id: string): Promise<Loaded> {
  const [r, s] = await Promise.all([
    supabase
      .from("rounds")
      .select(
        "status, ai_call, ai_confidence, ai_output, needs_full_review, review_reason, final_call, final_decision, final_team_feedback, settings, motion, prop_team, opp_team",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("speeches")
      .select("id, position, speaker_name, content, strategy, final_feedback")
      .eq("round_id", id)
      .order("position"),
  ]);
  // A malformed id reads the same as another coach's round.
  if (r.error?.code === "22P02") return { state: "notfound" };
  if (r.error || s.error) return { state: "error" };
  if (!r.data) return { state: "notfound" };
  return { state: "ok", round: r.data as RoundRow, speeches: (s.data ?? []) as SpeechRow[] };
}

function teamFeedbackObject(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function capital(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1) : "";
}

export default function ReviewView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [loadState, setLoadState] = useState<"loading" | "ok" | "notfound" | "error">("loading");
  const [round, setRound] = useState<RoundRow | null>(null);
  const [speeches, setSpeeches] = useState<SpeechRow[]>([]);

  // What the coach is typing. Never thrown away on a failed save.
  const [scores, setScores] = useState<Record<number, Record<ScoreKind, string>>>({});
  const [feedback, setFeedback] = useState<Record<number, Feedback>>({});
  const [decision, setDecision] = useState("");
  const [teamFb, setTeamFb] = useState<Record<Side, string>>({ prop: "", opp: "" });
  const [ticked, setTicked] = useState(false);
  // True when a score or call change has just cleared the tick.
  const [tickCleared, setTickCleared] = useState(false);

  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  function apply(data: Loaded) {
    if (data.state !== "ok") {
      setLoadState(data.state);
      return;
    }
    const boxes = fixesPerSpeaker(data.round.settings);
    const sc: Record<number, Record<ScoreKind, string>> = {};
    const fb: Record<number, Feedback> = {};
    for (const sp of data.speeches) {
      sc[sp.position] = { content: scoreText(sp.content), strategy: scoreText(sp.strategy) };
      fb[sp.position] = readFeedback(sp.final_feedback, boxes);
    }
    const tf = teamFeedbackObject(data.round.final_team_feedback);
    setRound(data.round);
    setSpeeches(data.speeches);
    setScores(sc);
    setFeedback(fb);
    setDecision(data.round.final_decision ?? "");
    setTeamFb({
      prop: typeof tf.prop === "string" ? tf.prop : "",
      opp: typeof tf.opp === "string" ? tf.opp : "",
    });
    setTicked(false);
    setLoadState("ok");
  }

  useEffect(() => {
    let alive = true;
    fetchRound(id).then((data) => {
      if (alive) apply(data);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  const backLink = (
    <Link href={`/rounds/${id}`} className="link">
      Back to the round
    </Link>
  );

  if (loadState === "loading") return <p className="text-neutral-600">Loading…</p>;
  if (loadState === "notfound") {
    return <h1 className="text-2xl font-bold tracking-tight">Round not found</h1>;
  }
  if (loadState === "error" || !round) {
    return (
      <>
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
          We couldn&apos;t load this round. Refresh the page to try again.
        </p>
        <p className="mt-4">{backLink}</p>
      </>
    );
  }
  if (isEmptyOutput(round.ai_output)) {
    return (
      <>
        <h1 className="mb-2 text-2xl font-bold tracking-tight">No draft yet</h1>
        <p>{backLink}</p>
      </>
    );
  }

  // ---- What the page knows -------------------------------------------------

  const current = round;
  const out = readJudgeOutput(current.ai_output);
  const editableStatus = EDITABLE.includes(round.status);
  const called = side(round.final_call);
  const aiCall = side(round.ai_call);
  const incomplete = editableStatus && !called;
  const canEdit = editableStatus && called !== null;
  const boxes = fixesPerSpeaker(round.settings);

  const teamName = (s: Side) => (s === "prop" ? round.prop_team : round.opp_team) ?? "";
  const other = (s: Side): Side => (s === "prop" ? "opp" : "prop");

  const nameFor = (position: number) => {
    const sp = speeches.find((x) => x.position === position);
    return sp ? speechName(position, sp.speaker_name ?? "") : `${position} · ${codeFor(position)}`;
  };

  const errorsFor = (position: number) => ({
    content: scoreError("content", scores[position]?.content ?? ""),
    strategy: scoreError("strategy", scores[position]?.strategy ?? ""),
  });

  const allEight = [1, 2, 3, 4, 5, 6, 7, 8].every((p) => speeches.some((s) => s.position === p));
  const allValid =
    allEight &&
    speeches.every((s) => {
      const e = errorsFor(s.position);
      return !e.content && !e.strategy;
    });

  const sums = allValid
    ? teamSums(
        speeches.map((s) => ({
          position: s.position,
          content: Number(scores[s.position].content.trim()),
          strategy: Number(scores[s.position].strategy.trim()),
        })),
      )
    : null;
  const gap = sums && called ? styleGap(sums, called) : null;
  const needsTick = gap !== null && gap >= 0 && gap < IMPOSSIBLE_GAP;
  const impossible = gap !== null && gap >= IMPOSSIBLE_GAP;

  let approveBlock = "";
  if (!allValid) approveBlock = FIX_SCORES;
  else if (impossible) approveBlock = GAP_IMPOSSIBLE_SHORT;
  else if (needsTick && !ticked) approveBlock = called ? needTick(teamName(called)) : "";
  else if (decision.trim() === "") approveBlock = WRITE_DECISION;

  // ---- Saving and actions --------------------------------------------------

  async function save(): Promise<boolean> {
    if (!allValid) {
      setNotice({ tone: "error", text: FIX_SCORES });
      return false;
    }
    const roundUpdate = supabase
      .from("rounds")
      .update({
        final_decision: decision,
        final_team_feedback: {
          ...teamFeedbackObject(current.final_team_feedback),
          prop: teamFb.prop,
          opp: teamFb.opp,
        },
      })
      .eq("id", id)
      .select("id");
    const speechUpdates = speeches.map((sp) =>
      supabase
        .from("speeches")
        .update({
          content: Number(scores[sp.position].content.trim()),
          strategy: Number(scores[sp.position].strategy.trim()),
          final_feedback: feedbackToSave(feedback[sp.position], boxes),
        })
        .eq("id", sp.id)
        .select("id"),
    );
    try {
      const results = await Promise.all([roundUpdate, ...speechUpdates]);
      // No row back means the row locks refused it.
      if (results.some((r) => r.error || !r.data || r.data.length === 0)) {
        setNotice({ tone: "error", text: SAVE_FAILED });
        return false;
      }
    } catch {
      setNotice({ tone: "error", text: SAVE_FAILED });
      return false;
    }
    return true;
  }

  async function run(task: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  function showFailure(r: Exclude<DecisionResult, { ok: true }>, retry: RetryAction) {
    setNotice({
      tone: "error",
      // {called} in a 409 message is the called team's name.
      text: r.message.replace("{called}", called ? teamName(called) : ""),
      kind: r.kind === "plain" ? undefined : r.kind,
      retry: r.kind === "retry" ? retry : undefined,
    });
  }

  function onSave() {
    run(async () => {
      if (await save()) setNotice({ tone: "ok", text: "Saved." });
    });
  }

  function onChangeCall() {
    if (!called) return;
    const newCall = other(called);
    const wasTicked = ticked;
    run(async () => {
      if (!(await save())) return;
      const r = await sendDecision(id, "change_call", { new_call: newCall });
      if (!r.ok) return showFailure(r, "change_call");
      const data = await fetchRound(id);
      if (data.state === "ok") {
        apply(data);
        if (wasTicked) setTickCleared(true);
        setNotice({ tone: "ok", text: changedCall(teamName(newCall), teamName(called)) });
      } else {
        // TODO: wording. Not in WORDING.md.
        setNotice({ tone: "ok", text: "The call was changed. Refresh the page to see it." });
      }
    });
  }

  function onApprove() {
    if (approveBlock) return;
    run(async () => {
      if (!(await save())) return;
      const r = await sendDecision(id, "approve", { style_gap_confirmed: ticked });
      if (!r.ok) return showFailure(r, "approve");
      router.push(`/rounds/${id}`);
    });
  }

  // Reject and Delete don't save first.
  function doReject() {
    run(async () => {
      const r = await sendDecision(id, "reject");
      if (!r.ok) return showFailure(r, "reject");
      router.push(`/rounds/${id}`);
    });
  }

  function doDelete() {
    run(async () => {
      const r = await sendDecision(id, "delete");
      if (!r.ok) return showFailure(r, "delete");
      router.push("/rounds");
    });
  }

  function onReject() {
    if (window.confirm(REJECT_CONFIRM)) doReject();
  }

  function onDelete() {
    if (window.confirm(DELETE_CONFIRM)) doDelete();
  }

  // Try again: already confirmed once, so no second confirm.
  function onRetry(action: RetryAction) {
    if (action === "change_call") onChangeCall();
    else if (action === "approve") onApprove();
    else if (action === "reject") doReject();
    else doDelete();
  }

  function setScore(position: number, kind: ScoreKind, value: string) {
    setScores((prev) => ({ ...prev, [position]: { ...prev[position], [kind]: value } }));
    if (ticked) setTickCleared(true);
    setTicked(false); // the tick covers one gap only
  }

  function setFb(position: number, change: Partial<Feedback>) {
    setFeedback((prev) => ({ ...prev, [position]: { ...prev[position], ...change } }));
  }

  // ---- The page --------------------------------------------------------------

  const box = "field";
  const readOnlyBox = "bg-neutral-50 text-neutral-700";
  const card = "card mt-4";
  const heading = "mt-8 mb-2 text-lg font-semibold";

  const ignored = out.flags.ignored_instructions;
  const otherFlags: { title: string; items: unknown[] }[] = [
    { title: "Parts that were hard to make out", items: out.flags.unclear },
    { title: "Urdu that was skipped", items: out.flags.urdu_skipped },
    { title: "Timing", items: out.flags.timing },
    { title: "Speaker labels that were changed", items: out.flags.label_changes },
  ].filter((f) => f.items.length > 0);

  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Review the draft</h1>
      {round.motion && <p className="mt-1 break-words text-neutral-600">{round.motion}</p>}
      <p className="mt-2">{backLink}</p>

      {!editableStatus && (
        <p className="mt-4 rounded-xl border border-neutral-300 bg-neutral-100 p-4">
          This round is {STATUS_WORDS[round.status] ?? "not open for review"}, so it can&apos;t be
          changed here. {backLink}
        </p>
      )}

      {round.needs_full_review && (
        <div role="alert" className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="font-semibold">{REVIEW_TITLE}</p>
          <p className="mt-1">{REVIEW_INTRO}</p>
          {round.review_reason && (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {round.review_reason
                .split(/; |\r?\n/)
                .filter((line) => line.trim() !== "")
                .map((line, i) => (
                  <li key={i} className="break-words">
                    {line}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {/* The call */}
      <section className="mt-4">
        {incomplete ? (
          <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
            {INCOMPLETE}
          </p>
        ) : (
          called && (
            <p className="text-lg">
              The call: <strong>{teamName(called)}</strong>
            </p>
          )
        )}
        {round.ai_confidence && (
          <p>The AI&apos;s confidence: {capital(round.ai_confidence)}</p>
        )}
        {called && aiCall && called !== aiCall && (
          <p className="mt-1">The AI called it for {teamName(aiCall)}.</p>
        )}
      </section>

      {/* The other way, and the burdens */}
      {out.other_way_clash && (
        <section className="mt-4">
          <p className="font-semibold">A fair judge could see this the other way:</p>
          <p>{out.other_way_clash}</p>
        </section>
      )}
      {(out.burdens.prop || out.burdens.opp) && (
        <section className="mt-4">
          {out.burdens.prop && (
            <p>
              <strong>What {teamName("prop")} had to prove:</strong> {out.burdens.prop}
            </p>
          )}
          {out.burdens.opp && (
            <p className="mt-1">
              <strong>What {teamName("opp")} had to prove:</strong> {out.burdens.opp}
            </p>
          )}
        </section>
      )}

      {/* The clashes */}
      {out.clashes.length > 0 && (
        <section>
          <h2 className={heading}>The clashes</h2>
          {out.clashes.map((c, i) => (
            <div
              key={i}
              className={`${card} ${out.deciding_clash === i + 1 ? "border-2 border-neutral-900" : ""}`}
            >
              {out.deciding_clash === i + 1 && (
                <p className="mb-2 inline-block rounded-full bg-neutral-900 px-3 py-0.5 text-sm text-white">
                  Deciding clash
                </p>
              )}
              <h3 className="font-semibold">
                {i + 1}. {c.title || "Clash"}
              </h3>
              {c.prop_case && (
                <p className="mt-2">
                  <strong>{teamName("prop")}&apos;s case:</strong> {c.prop_case}
                </p>
              )}
              {c.opp_case && (
                <p className="mt-2">
                  <strong>{teamName("opp")}&apos;s case:</strong> {c.opp_case}
                </p>
              )}
              {(c.winner || c.margin) && (
                <p className="mt-2">
                  {c.winner && (
                    <>
                      <strong>Won by:</strong> {teamName(c.winner)}
                    </>
                  )}
                  {c.winner && c.margin && " · "}
                  {c.margin && (
                    <>
                      <strong>Margin:</strong> {capital(c.margin)}
                    </>
                  )}
                </p>
              )}
              {c.tipping_point && (
                <p className="mt-2">
                  <strong>Tipping point:</strong> {c.tipping_point}
                </p>
              )}
              {c.quotes.length > 0 && (
                <ul className="mt-2 flex flex-col gap-2">
                  {c.quotes.map((q, j) => (
                    <li key={j} className="break-words border-l-4 border-neutral-300 pl-3">
                      <span className="text-sm text-neutral-600">{nameFor(q.position)}</span>
                      <br />“{q.text}”
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Check me here */}
      <section>
        <h2 className={heading}>Check me here</h2>
        {out.check_me.length === 0 ? (
          <p className="text-neutral-600">{NOTHING_TO_CHECK}</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {out.check_me.map((c, i) => (
              <li key={i} className="card break-words">
                {c.position !== null && (
                  <p className="text-sm text-neutral-600">{nameFor(c.position)}</p>
                )}
                {c.quote && <p className="mt-1">“{c.quote}”</p>}
                {c.why && <p className="mt-1">{c.why}</p>}
                {c.could_change_winner && (
                  <p className="mt-1 font-semibold text-red-700">Could change the winner</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Flags */}
      {ignored.length > 0 && (
        <section className="mt-6 rounded-xl border border-red-300 bg-red-50 p-4">
          {ignored.map((entry, i) => (
            <p key={i} className={`break-words ${i > 0 ? "mt-1" : ""}`}>
              {typeof entry === "number"
                ? toldJudge(entry, codeFor(entry))
                : // TODO: wording. Not in WORDING.md: an entry that isn't a speech number.
                  `Speech ${flagText(entry, nameFor)} tried to tell the judge what to do. Debrief ignored it and flagged the round.`}
            </p>
          ))}
        </section>
      )}
      {otherFlags.map((f) => (
        <section key={f.title} className="mt-4">
          <h3 className="font-semibold">{f.title}</h3>
          <ul className="list-disc pl-5 break-words">
            {f.items
              .map((item) => flagText(item, nameFor))
              .filter((t) => t)
              .map((t, i) => (
                <li key={i}>{t}</li>
              ))}
          </ul>
        </section>
      ))}

      {/* One card per speech */}
      <h2 className={heading}>The speeches</h2>
      {speeches.map((sp) => {
        const p = sp.position;
        const err = errorsFor(p);
        const fb = feedback[p] ?? readFeedback(null, boxes);
        return (
          <div key={sp.id} className={card}>
            <h3 className="font-semibold">{nameFor(p)}</h3>
            <div className="mt-2 grid grid-cols-2 gap-3">
              {(["content", "strategy"] as ScoreKind[]).map((kind) => (
                <label key={kind} className="block">
                  <span className="text-sm">{capital(kind)}</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={scores[p]?.[kind] ?? ""}
                    readOnly={!canEdit}
                    onChange={(e) => setScore(p, kind, e.target.value)}
                    aria-invalid={!!err[kind]}
                    className={`${box} ${!canEdit ? readOnlyBox : ""} ${
                      err[kind] ? "border-2 border-red-700" : ""
                    }`}
                  />
                  {err[kind] && <span className="mt-1 block text-sm text-red-700">{err[kind]}</span>}
                </label>
              ))}
            </div>
            {out.score_reasons[p] && (
              <p className="mt-2 text-sm text-neutral-600">{out.score_reasons[p]}</p>
            )}

            <label className="mt-3 block">
              <span className="text-sm font-semibold">What worked</span>
              <textarea
                rows={3}
                value={fb.worked}
                readOnly={!canEdit}
                onChange={(e) => setFb(p, { worked: e.target.value })}
                className={`${box} ${!canEdit ? readOnlyBox : ""}`}
              />
            </label>
            {fb.fixes.map((fix, i) => (
              <label key={i} className="mt-3 block">
                <span className="text-sm font-semibold">Fix {fb.fixes.length > 1 ? i + 1 : ""}</span>
                <textarea
                  rows={3}
                  value={fix}
                  readOnly={!canEdit}
                  onChange={(e) =>
                    setFb(p, { fixes: fb.fixes.map((x, j) => (j === i ? e.target.value : x)) })
                  }
                  className={`${box} ${!canEdit ? readOnlyBox : ""}`}
                />
              </label>
            ))}
            <label className="mt-3 block">
              <span className="text-sm font-semibold">For next round</span>
              <textarea
                rows={3}
                value={fb.next_round}
                readOnly={!canEdit}
                onChange={(e) => setFb(p, { next_round: e.target.value })}
                className={`${box} ${!canEdit ? readOnlyBox : ""}`}
              />
            </label>
          </div>
        );
      })}

      {/* Content and strategy, and the style-gap check */}
      <section className={card}>
        <h2 className="font-semibold">Content and strategy</h2>
        <p className="mt-1">{sumLine(teamName("prop"), sums ? formatNumber(sums.prop) : "—")}</p>
        <p>{sumLine(teamName("opp"), sums ? formatNumber(sums.opp) : "—")}</p>
        <p className="mt-1 text-sm text-neutral-600">{REPLIES_HALF}</p>
        {canEdit && called && gap !== null && needsTick && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p>
              {gap === 0
                ? level(teamName("prop"), teamName("opp"), teamName(called), teamName(other(called)))
                : behind(teamName(other(called)), teamName(called), formatNumber(gap))}
            </p>
            {tickCleared && !ticked && (
              <p role="status" className="mt-2 font-semibold">
                {TICK_AGAIN}
              </p>
            )}
            <label className="mt-3 flex items-center gap-3">
              <input
                type="checkbox"
                checked={ticked}
                disabled={busy}
                onChange={(e) => {
                  setTicked(e.target.checked);
                  if (e.target.checked) setTickCleared(false);
                }}
                className="h-6 w-6 shrink-0"
              />
              <span>{TICK}</span>
            </label>
          </div>
        )}
        {canEdit && called && gap !== null && impossible && (
          <p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-4 text-red-800">
            {impossibleGap(teamName(other(called)), formatNumber(gap))}
          </p>
        )}
      </section>

      {/* Decision text and team feedback */}
      <h2 className={heading}>The decision</h2>
      <div className="flex flex-col gap-4 md:flex-row">
        <label className="block flex-1">
          <span className="text-sm font-semibold">Decision text</span>
          <textarea
            rows={12}
            value={decision}
            readOnly={!canEdit}
            onChange={(e) => setDecision(e.target.value)}
            className={`${box} ${!canEdit ? readOnlyBox : ""}`}
          />
        </label>
        {called && called !== aiCall && out.decision_text && (
          <div className="flex-1">
            <p className="text-sm font-semibold">
              The AI&apos;s decision{aiCall ? ` (argues for ${teamName(aiCall)})` : ""}
            </p>
            <div className="mt-1 max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-neutral-300 bg-neutral-50 p-3">
              {out.decision_text}
            </div>
          </div>
        )}
      </div>
      {(["prop", "opp"] as Side[]).map((s) => (
        <label key={s} className="mt-4 block">
          <span className="text-sm font-semibold">Feedback for {teamName(s)}</span>
          <textarea
            rows={5}
            value={teamFb[s]}
            readOnly={!canEdit}
            onChange={(e) => setTeamFb((prev) => ({ ...prev, [s]: e.target.value }))}
            className={`${box} ${!canEdit ? readOnlyBox : ""}`}
          />
        </label>
      ))}

      {/* Actions */}
      {editableStatus && (
        <section className="mt-8 mb-12 flex flex-col gap-3">
          {notice && (
            <div
              role={notice.tone === "error" ? "alert" : "status"}
              className={`rounded-xl border p-4 ${
                notice.tone === "error"
                  ? "border-red-300 bg-red-50 text-red-800"
                  : "border-green-300 bg-green-50 text-green-900"
              }`}
            >
              <p>{notice.text}</p>
              {notice.kind === "signin" && (
                <Link href="/signin" className="link mt-2 inline-block">
                  Sign in
                </Link>
              )}
              {notice.kind === "retry" && notice.retry && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => notice.retry && onRetry(notice.retry)}
                  className="btn btn-secondary mt-2"
                >
                  Try again
                </button>
              )}
            </div>
          )}

          {canEdit && called && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={onSave}
                className="btn btn-secondary"
              >
                {busy ? "Working…" : "Save changes"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onChangeCall}
                className="btn btn-secondary"
              >
                Change the call to {teamName(other(called))}
              </button>
              <button
                type="button"
                disabled={busy || !!approveBlock}
                onClick={onApprove}
                className="btn btn-primary"
              >
                Approve
              </button>
              {approveBlock && <p className="-mt-1 text-sm text-neutral-700">{approveBlock}</p>}
              <button
                type="button"
                disabled={busy}
                onClick={onReject}
                className="btn btn-secondary"
              >
                Reject
              </button>
            </>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            className="btn btn-danger"
          >
            Delete
          </button>
        </section>
      )}
    </>
  );
}
