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
import Confidence from "@/components/ui/Confidence";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import SpeechTag from "@/components/ui/SpeechTag";
import Stage from "@/components/ui/Stage";
import TeamName from "@/components/ui/TeamName";
import Warning from "@/components/ui/Warning";

// Umair's wording from WORDING.md ("Review page") where it has a line.
// Strings marked TODO: wording are not in WORDING.md and are still placeholders.

const EDITABLE = ["ready", "needs_review"];

// TODO: wording. Not in WORDING.md.
const STATUS_WORDS: Record<string, string> = {
  draft: "not judged yet",
  transcribing: "still being turned into text",
  cuts_ready: "waiting for you to check the cuts",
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
// "{team}: content and strategy {sum}"; the team is drawn by TeamName.
const sumLine = (sum: string) => `: content and strategy ${sum}`;

// TODO: wording. Not in WORDING.md.
const FIX_SCORES = "Fix the scores marked in amber first.";
// Shown in place of a team's sum until every score is a valid one.
const NOT_COUNTED = "not counted yet";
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

  if (loadState === "loading") return <Loading count={4} />;
  if (loadState === "notfound") {
    return (
      <>
        <h1 className="page-title">Round not found</h1>
        {/* TODO: wording. Not in WORDING.md. */}
        <EmptyState className="mt-8" action={{ href: "/rounds", label: "Your rounds" }}>
          It may have been deleted, or it belongs to another account.
        </EmptyState>
      </>
    );
  }
  if (loadState === "error" || !round) {
    return (
      <>
        <Warning role="alert">
          <p>We couldn&apos;t load this round. Refresh the page to try again.</p>
        </Warning>
        <p className="mt-6">{backLink}</p>
      </>
    );
  }
  if (isEmptyOutput(round.ai_output)) {
    return (
      <>
        <h1 className="page-title">No draft yet</h1>
        <p className="mt-6">{backLink}</p>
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
  const heading = "section-title";

  const ignored = out.flags.ignored_instructions;
  const otherFlags: { title: string; items: unknown[] }[] = [
    { title: "Parts that were hard to make out", items: out.flags.unclear },
    { title: "Urdu that was skipped", items: out.flags.urdu_skipped },
    { title: "Timing", items: out.flags.timing },
    { title: "Speaker labels that were changed", items: out.flags.label_changes },
  ].filter((f) => f.items.length > 0);

  return (
    <div className="review">
      <header className="review-block">
        <h1 className="page-title">Review the draft</h1>
        {round.motion && <p className="lead break-words">{round.motion}</p>}
        <p>{backLink}</p>

        {!editableStatus && (
          <p className="note-box">
            This round is {STATUS_WORDS[round.status] ?? "not open for review"}, so it can&apos;t be
            changed here. {backLink}
          </p>
        )}

        {round.needs_full_review && (
          <Warning role="alert" title={REVIEW_TITLE}>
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
          </Warning>
        )}
      </header>

      {/* The call */}
      <section className="review-block" aria-label="The call">
        {incomplete ? (
          <Warning role="alert">
            <p>{INCOMPLETE}</p>
          </Warning>
        ) : (
          called && (
            <p className="review-call">
              <span>The call:</span> <TeamName side={called} name={teamName(called)} />
            </p>
          )
        )}
        {round.ai_confidence && (
          <Confidence level={round.ai_confidence} label="The AI's confidence" />
        )}
        {called && aiCall && called !== aiCall && (
          <p className="text-fg-2">The AI called it for {teamName(aiCall)}.</p>
        )}
      </section>

      {/* The other way, and the burdens */}
      {(out.other_way_clash || out.burdens.prop || out.burdens.opp) && (
        <section className="review-block" aria-label="The other way, and what each side had to prove">
          {out.other_way_clash && (
            <div className="paper">
              <p className="font-bold">A fair judge could see this the other way:</p>
              <p>{out.other_way_clash}</p>
            </div>
          )}
          {(out.burdens.prop || out.burdens.opp) && (
            <Stage
              prop={
                out.burdens.prop && (
                  <p>
                    <strong>
                      What <TeamName side="prop" name={teamName("prop")} /> had to prove:
                    </strong>{" "}
                    {out.burdens.prop}
                  </p>
                )
              }
              opp={
                out.burdens.opp && (
                  <p>
                    <strong>
                      What <TeamName side="opp" name={teamName("opp")} /> had to prove:
                    </strong>{" "}
                    {out.burdens.opp}
                  </p>
                )
              }
            />
          )}
        </section>
      )}

      {/* The clashes */}
      {out.clashes.length > 0 && (
        <section className="review-block">
          <h2 className={heading}>The clashes</h2>
          {out.clashes.map((c, i) => (
            <div key={i} className="clash">
              <h3 className="item-title">
                {i + 1}. {c.title || "Clash"}
              </h3>
              {out.deciding_clash === i + 1 && <p className="clash-tag">Deciding clash</p>}
              {(c.prop_case || c.opp_case) && (
                <Stage
                  versus
                  prop={
                    c.prop_case && (
                      <div className="paper case case-prop">
                        <p>
                          <TeamName side="prop" name={`${teamName("prop")}'s case`} />
                        </p>
                        <p>{c.prop_case}</p>
                      </div>
                    )
                  }
                  opp={
                    c.opp_case && (
                      <div className="paper case case-opp">
                        <p>
                          <TeamName side="opp" name={`${teamName("opp")}'s case`} />
                        </p>
                        <p>{c.opp_case}</p>
                      </div>
                    )
                  }
                />
              )}
              {(c.winner || c.margin) && (
                <p className="clash-facts">
                  {c.winner && (
                    <span>
                      <strong>Won by:</strong> <TeamName side={c.winner} name={teamName(c.winner)} />
                    </span>
                  )}
                  {c.margin && (
                    <span>
                      <strong>Margin:</strong> {capital(c.margin)}
                    </span>
                  )}
                </p>
              )}
              {c.tipping_point && (
                <p className="max-w-[65ch]">
                  <span className="lead-in">Tipping point:</span> {c.tipping_point}
                </p>
              )}
              {c.quotes.length > 0 && (
                <ul className="flex flex-col gap-4">
                  {c.quotes.map((q, j) => (
                    <li key={j} className="quote break-words">
                      <SpeechTag
                        position={q.position}
                        name={speeches.find((x) => x.position === q.position)?.speaker_name}
                        inline
                      />
                      <p>“{q.text}”</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Check me here */}
      <section className="review-block">
        <h2 className={heading}>Check me here</h2>
        {out.check_me.length === 0 ? (
          <p className="text-fg-2">{NOTHING_TO_CHECK}</p>
        ) : (
          <ol className="check-list">
            {out.check_me.map((c, i) => (
              <li key={i} className="card break-words">
                {c.position !== null && (
                  <p>
                    <SpeechTag
                      position={c.position}
                      name={speeches.find((x) => x.position === c.position)?.speaker_name}
                      inline
                    />
                  </p>
                )}
                {c.quote && <p>“{c.quote}”</p>}
                {c.why && <p>{c.why}</p>}
                {c.could_change_winner && (
                  <Warning boxed={false}>
                    <p className="font-bold">Could change the winner</p>
                  </Warning>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Flags */}
      {(ignored.length > 0 || otherFlags.length > 0) && (
        <section className="review-block" aria-label="Flags">
          {ignored.length > 0 && (
            <Warning>
              {ignored.map((entry, i) => (
                <p key={i} className={`break-words ${i > 0 ? "mt-1" : ""}`}>
                  {typeof entry === "number"
                    ? toldJudge(entry, codeFor(entry))
                    : // TODO: wording. Not in WORDING.md: an entry that isn't a speech number.
                      `Speech ${flagText(entry, nameFor)} tried to tell the judge what to do. Debrief ignored it and flagged the round.`}
                </p>
              ))}
            </Warning>
          )}
          {otherFlags.map((f) => (
            <div key={f.title}>
              <h3 className="item-title">{f.title}</h3>
              <ul className="mt-2 list-disc pl-5 break-words">
                {f.items
                  .map((item) => flagText(item, nameFor))
                  .filter((t) => t)
                  .map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* One block per speech */}
      <section className="review-block">
        <h2 className={heading}>The speeches</h2>
        {speeches.map((sp) => {
          const p = sp.position;
          const err = errorsFor(p);
          const fb = feedback[p] ?? readFeedback(null, boxes);
          return (
            <div key={sp.id} className="speech">
              <h3 className="m-0">
                <SpeechTag position={p} name={sp.speaker_name} pinned />
              </h3>
              <div className="scores">
                {(["content", "strategy"] as ScoreKind[]).map((kind) => (
                  <label key={kind} className="flex flex-col gap-2">
                    <span className="label">{capital(kind)}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={scores[p]?.[kind] ?? ""}
                      readOnly={!canEdit}
                      onChange={(e) => setScore(p, kind, e.target.value)}
                      aria-invalid={!!err[kind]}
                      className={`${box} score-field`}
                    />
                  </label>
                ))}
              </div>
              {(err.content || err.strategy) && (
                <Warning boxed={false}>
                  {err.content && <p>{err.content}</p>}
                  {err.strategy && <p>{err.strategy}</p>}
                </Warning>
              )}
              {out.score_reasons[p] && (
                <p className="hint max-w-[65ch]">{out.score_reasons[p]}</p>
              )}

              <label className="flex flex-col gap-2">
                <span className="label">What worked</span>
                <textarea
                  rows={3}
                  value={fb.worked}
                  readOnly={!canEdit}
                  onChange={(e) => setFb(p, { worked: e.target.value })}
                  className={box}
                />
              </label>
              {fb.fixes.map((fix, i) => (
                <label key={i} className="flex flex-col gap-2">
                  <span className="label">Fix {fb.fixes.length > 1 ? i + 1 : ""}</span>
                  <textarea
                    rows={3}
                    value={fix}
                    readOnly={!canEdit}
                    onChange={(e) =>
                      setFb(p, { fixes: fb.fixes.map((x, j) => (j === i ? e.target.value : x)) })
                    }
                    className={box}
                  />
                </label>
              ))}
              <label className="flex flex-col gap-2">
                <span className="label">For next round</span>
                <textarea
                  rows={3}
                  value={fb.next_round}
                  readOnly={!canEdit}
                  onChange={(e) => setFb(p, { next_round: e.target.value })}
                  className={box}
                />
              </label>
            </div>
          );
        })}
      </section>

      {/* Content and strategy, and the style-gap check */}
      <section className="review-block">
        <h2 className={heading}>Content and strategy</h2>
        <div className="sums">
          <p>
            <TeamName side="prop" name={teamName("prop")} />
            {sumLine(sums ? formatNumber(sums.prop) : NOT_COUNTED)}
          </p>
          <p>
            <TeamName side="opp" name={teamName("opp")} />
            {sumLine(sums ? formatNumber(sums.opp) : NOT_COUNTED)}
          </p>
        </div>
        <p className="hint">{REPLIES_HALF}</p>
        {canEdit && called && gap !== null && needsTick && (
          <Warning>
            <p>
              {gap === 0
                ? level(teamName("prop"), teamName("opp"), teamName(called), teamName(other(called)))
                : behind(teamName(other(called)), teamName(called), formatNumber(gap))}
            </p>
            {tickCleared && !ticked && (
              <p role="status" className="mt-2 font-bold">
                {TICK_AGAIN}
              </p>
            )}
            <label className="mt-4 flex items-center gap-3 text-fg">
              <input
                type="checkbox"
                checked={ticked}
                disabled={busy}
                onChange={(e) => {
                  setTicked(e.target.checked);
                  if (e.target.checked) setTickCleared(false);
                }}
              />
              <span>{TICK}</span>
            </label>
          </Warning>
        )}
        {canEdit && called && gap !== null && impossible && (
          <Warning role="alert">
            <p>{impossibleGap(teamName(other(called)), formatNumber(gap))}</p>
          </Warning>
        )}
      </section>

      {/* Decision text and team feedback */}
      <section className="review-block">
        <h2 className={heading}>The decision</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          <label className="flex flex-col gap-2">
            <span className="label">Decision text</span>
            <textarea
              rows={12}
              value={decision}
              readOnly={!canEdit}
              onChange={(e) => setDecision(e.target.value)}
              className={box}
            />
          </label>
          {called && called !== aiCall && out.decision_text && (
            <div className="flex min-w-0 flex-col gap-2">
              <p className="label">
                The AI&apos;s decision{aiCall ? ` (argues for ${teamName(aiCall)})` : ""}
              </p>
              <div className="paper max-h-[32rem] overflow-y-auto whitespace-pre-wrap break-words">
                {out.decision_text}
              </div>
            </div>
          )}
        </div>
        <Stage
          prop={
            <label className="flex flex-col gap-2">
              <span className="label">
                Feedback for <TeamName side="prop" name={teamName("prop")} />
              </span>
              <textarea
                rows={5}
                value={teamFb.prop}
                readOnly={!canEdit}
                onChange={(e) => setTeamFb((prev) => ({ ...prev, prop: e.target.value }))}
                className={box}
              />
            </label>
          }
          opp={
            <label className="flex flex-col gap-2">
              <span className="label">
                Feedback for <TeamName side="opp" name={teamName("opp")} />
              </span>
              <textarea
                rows={5}
                value={teamFb.opp}
                readOnly={!canEdit}
                onChange={(e) => setTeamFb((prev) => ({ ...prev, opp: e.target.value }))}
                className={box}
              />
            </label>
          }
        />
      </section>

      {/* Actions */}
      {editableStatus && (
        <section className="review-block mb-6" aria-label="Your decision">
          {notice &&
            (notice.tone === "error" ? (
              <Warning role="alert">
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
                    className="btn btn-secondary mt-3"
                  >
                    Try again
                  </button>
                )}
              </Warning>
            ) : (
              <div role="status" className="note-box">
                <p>{notice.text}</p>
              </div>
            ))}

          <div className="actions">
            {canEdit && called && (
              <>
                <button
                  type="button"
                  disabled={busy || !!approveBlock}
                  onClick={onApprove}
                  className="btn btn-primary"
                >
                  Approve
                </button>
                <button type="button" disabled={busy} onClick={onSave} className="btn btn-secondary">
                  {busy ? "Working…" : "Save changes"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onChangeCall}
                  className="btn btn-secondary btn-wrap"
                >
                  Change the call to {teamName(other(called))}
                </button>
                <button type="button" disabled={busy} onClick={onReject} className="btn btn-secondary">
                  Reject
                </button>
              </>
            )}
            <button type="button" disabled={busy} onClick={onDelete} className="btn btn-danger">
              Delete
            </button>
          </div>
          {canEdit && called && approveBlock && <p className="hint">{approveBlock}</p>}
        </section>
      )}
    </div>
  );
}
