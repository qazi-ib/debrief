"use client";

// The review screen. Two ways in:
//
// - A coach's own round (ReviewView.tsx, /rounds/[id]/review): reads the round
//   from Supabase and saves what the coach types.
// - Sample mode (SampleReview.tsx, for Qazi's /sample page): the data and an
//   audio address come in from outside. Nothing is saved, and there is no
//   Approve, Reject or Delete. Scores can still be changed, and the style-gap
//   check still reacts. Speakers show as initials (or their role when there is
//   no name), never full names.
//
// A coach may write only content, strategy and final_feedback on speeches,
// and only final_decision, final_team_feedback and final_dissent on rounds,
// and only while the round is ready or needs_review (CLAUDE.md rule 4).
// Everything else goes through /api/decision.
//
// dissent, final_dissent, upload_mode, the speeches' start_ms, end_ms, shaky,
// urdu and heard, and round_transcripts may all be empty or missing. Each part
// that uses them simply hides.

import "@fontsource/noto-nastaliq-urdu/arabic-400.css";
import "./review.css";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import {
  findQuote,
  formatTime,
  indexWords,
  playFromSeconds,
  readSpots,
  readWords,
  type QuoteMatch,
  type Word,
} from "@/lib/findQuote";
import Confidence from "@/components/ui/Confidence";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import SpeechTag from "@/components/ui/SpeechTag";
import Stage from "@/components/ui/Stage";
import TeamName from "@/components/ui/TeamName";
import Warning from "@/components/ui/Warning";
import { whatsappLink, whatsappText } from "./whatsapp";
import ClashBoard from "./ClashBoard";
import Verdict from "./Verdict";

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

// New lines for this page, from Umair's brief or written in WORDING.md's voice.
const CONFIDENCE_LABEL = "The judge's own confidence";
const DISSENT_TITLE = "What a judge on the other side would say";
const DISSENT_HINT =
  "The strongest case for the other team, written by the same AI judge. It isn't a second judge or a vote.";
const NOT_WORD_FOR_WORD = "Not found word for word. Check this one.";
const NOT_CREDITED = "Not credited";
const URDU_HINT = "Shown so you can check it. The judge gave no credit for it.";
const SHAKY_TITLE = "Shaky spots";
const SHAKY_HINT = "Words that were hard to hear. Check them before you trust a quote from here.";
const heardLine = (pct: string) => `${pct}% heard clearly`;
const shakyCount = (n: number) =>
  n === 0
    ? "No shaky spots: every word was heard clearly."
    : `${n} shaky ${n === 1 ? "spot" : "spots"} in the recording, where words were hard to hear. Each speech lists its own.`;
const PLAY_FAILED = "We couldn't play the recording. Check your internet and try again.";
const PLAYING = (label: string, at: string) => `Playing ${label} from ${at}`;
const CLOSE_PLAYER = "Close the player";
const SEND_WHATSAPP = "Send on WhatsApp";
const WHATSAPP_HINT = "Opens WhatsApp with this speaker's feedback, without scores. You pick who gets it.";
// The clash board: the margins the judge may give (PLAN.md).
const MARGINS = ["close", "clear", "dominant"];

const SAMPLE_NOTE =
  "This is a sample, so nothing here is saved. Change a score and watch the style-gap check react, as it would in your own round.";

// Sample mode shows each speaker's initials, never a full name: "Ayesha
// Khan" becomes "AK". With no name, the speaker's role below.
function initials(name: string | null | undefined): string {
  if (typeof name !== "string") return "";
  return name
    .split(/[\s.\-_]+/)
    .map((part) => Array.from(part).find((ch) => /\p{L}/u.test(ch)) ?? "")
    .filter(Boolean)
    .slice(0, 3)
    .join("")
    .toLocaleUpperCase();
}

const ROLE: Record<number, string> = {
  1: "Prop first speaker",
  2: "Opp first speaker",
  3: "Prop second speaker",
  4: "Opp second speaker",
  5: "Prop third speaker",
  6: "Opp third speaker",
  7: "Opp reply",
  8: "Prop reply",
};

// ---- The data ----------------------------------------------------------------

export type ReviewRound = {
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
  upload_mode?: string | null;
  dissent?: string | null;
  final_dissent?: string | null;
};

export type ReviewSpeech = {
  id?: string;
  position: number;
  speaker_name?: string | null;
  content: number | null;
  strategy: number | null;
  final_feedback: unknown;
  // Sample mode only: used when final_feedback is empty.
  draft_feedback?: unknown;
  start_ms?: number | null;
  end_ms?: number | null;
  shaky?: unknown;
  urdu?: unknown;
  heard?: number | null;
};

// What sample mode takes from outside. See SampleReview.tsx.
export type SampleInput = {
  round: Partial<ReviewRound>;
  speeches: ReviewSpeech[];
  words?: unknown;
  audioUrl?: string | null;
};

type Loaded =
  | { state: "ok"; round: ReviewRound; speeches: ReviewSpeech[]; words: Word[]; userId: string | null }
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

const ROUND_COLUMNS =
  "status, ai_call, ai_confidence, ai_output, needs_full_review, review_reason, final_call, final_decision, final_team_feedback, settings, motion, prop_team, opp_team";
const ROUND_NEW_COLUMNS = ", upload_mode, dissent, final_dissent";
const SPEECH_COLUMNS = "id, position, speaker_name, content, strategy, final_feedback";
const SPEECH_NEW_COLUMNS = ", start_ms, end_ms, shaky, urdu, heard";

async function fetchRound(id: string): Promise<Loaded> {
  const read = (withNew: boolean) =>
    Promise.all([
      supabase
        .from("rounds")
        .select(ROUND_COLUMNS + (withNew ? ROUND_NEW_COLUMNS : ""))
        .eq("id", id)
        .maybeSingle(),
      supabase
        .from("speeches")
        .select(SPEECH_COLUMNS + (withNew ? SPEECH_NEW_COLUMNS : ""))
        .eq("round_id", id)
        .order("position"),
    ]);

  let [r, s] = await read(true);
  // A malformed id reads the same as another coach's round.
  if (r.error?.code === "22P02") return { state: "notfound" };
  // A database without the new columns yet: read the old ones, so the page
  // still works without the new parts.
  if (r.error || s.error) [r, s] = await read(false);
  if (r.error?.code === "22P02") return { state: "notfound" };
  if (r.error || s.error) return { state: "error" };
  if (!r.data) return { state: "notfound" };

  const round = r.data as unknown as ReviewRound;
  let words: Word[] = [];
  if (round.upload_mode === "one") {
    // Missing or unreadable: the quotes simply show without times.
    const t = await supabase.from("round_transcripts").select("words").eq("round_id", id).maybeSingle();
    if (!t.error && t.data) words = readWords((t.data as { words?: unknown }).words);
  }
  const { data: auth } = await supabase.auth.getSession();
  return {
    state: "ok",
    round,
    speeches: (s.data ?? []) as unknown as ReviewSpeech[],
    words,
    userId: auth.session?.user.id ?? null,
  };
}

function sampleLoaded(sample: SampleInput): Loaded & { state: "ok" } {
  const r = sample.round ?? {};
  const aiCall = side(r.ai_call);
  return {
    state: "ok",
    round: {
      status: "sample",
      ai_call: r.ai_call ?? null,
      ai_confidence: r.ai_confidence ?? null,
      ai_output: r.ai_output ?? null,
      needs_full_review: r.needs_full_review ?? null,
      review_reason: r.review_reason ?? null,
      final_call: side(r.final_call) ?? aiCall,
      final_decision: r.final_decision ?? null,
      final_team_feedback: r.final_team_feedback ?? null,
      settings: r.settings ?? null,
      motion: r.motion ?? null,
      prop_team: r.prop_team ?? null,
      opp_team: r.opp_team ?? null,
      upload_mode: r.upload_mode ?? "one",
      dissent: r.dissent ?? null,
      final_dissent: r.final_dissent ?? null,
    },
    speeches: (Array.isArray(sample.speeches) ? sample.speeches : []).filter(
      (s) => s && Number.isInteger(s.position) && s.position >= 1 && s.position <= 8,
    ),
    words: readWords(sample.words),
    userId: null,
  };
}

function teamFeedbackObject(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function capital(word: string): string {
  return word ? word[0].toUpperCase() + word.slice(1) : "";
}

function num(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x))) return Number(x);
  return null;
}

function hasFeedback(f: Feedback): boolean {
  return !!(f.worked.trim() || f.next_round.trim() || f.fixes.some((x) => x.trim()));
}

// What the boxes start with, from the data.
function startingForm(data: Loaded & { state: "ok" }, sample: boolean) {
  const boxes = fixesPerSpeaker(data.round.settings);
  const scores: Record<number, Record<ScoreKind, string>> = {};
  const feedback: Record<number, Feedback> = {};
  for (const sp of data.speeches) {
    scores[sp.position] = { content: scoreText(sp.content), strategy: scoreText(sp.strategy) };
    let fb = readFeedback(sp.final_feedback, boxes);
    if (sample && !hasFeedback(fb)) fb = readFeedback(sp.draft_feedback, boxes);
    feedback[sp.position] = fb;
  }
  const out = readJudgeOutput(data.round.ai_output);
  const tf = teamFeedbackObject(data.round.final_team_feedback);
  const aiTf = teamFeedbackObject(
    teamFeedbackObject(data.round.ai_output).team_feedback,
  );
  const pick = (key: Side) =>
    typeof tf[key] === "string" && (tf[key] as string)
      ? (tf[key] as string)
      : sample && typeof aiTf[key] === "string"
        ? (aiTf[key] as string)
        : "";
  // A coach's round: final_decision as it is (empty after a changed call, on
  // purpose). A sample: the AI's own text when nothing else is there.
  const decision =
    data.round.final_decision ??
    (sample && side(data.round.final_call) === side(data.round.ai_call) ? out.decision_text : "");
  // final_dissent is the coach's version; until there is one, the AI's.
  const dissent = data.round.final_dissent ?? data.round.dissent ?? "";
  return {
    scores,
    feedback,
    decision: decision ?? "",
    dissent: typeof dissent === "string" ? dissent : "",
    teamFb: { prop: pick("prop"), opp: pick("opp") },
  };
}

// A signed link to the round's recording, kept for 50 minutes of its hour.
type SignedLink = { url: string; at: number } | null;
const SIGNED_FOR_MS = 50 * 60 * 1000;

function freshLink(link: SignedLink): string | null {
  return link && Date.now() - link.at < SIGNED_FOR_MS ? link.url : null;
}

async function signLink(path: string): Promise<SignedLink> {
  if (!path) return null;
  const { data, error } = await supabase.storage.from("audio").createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return { url: data.signedUrl, at: Date.now() };
}

function PlayIcon() {
  return (
    <svg className="qplay-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
    </svg>
  );
}

// The chalk arrow between two cases, from the middle towards the clash's
// winner. Its length is the margin: close is short, clear is longer, dominant
// reaches the winner's paper. One for laptops (across) and one for phones (up
// or down); review.css shows the right one and points it at the winner.
const ARROW_REACH: Record<string, { across: number; down: number }> = {
  close: { across: 40, down: 30 },
  clear: { across: 64, down: 48 },
  dominant: { across: 100, down: 68 },
};

function Arrow({ margin }: { margin: string }) {
  const reach = ARROW_REACH[margin] ?? ARROW_REACH.clear;
  const x = 80 + reach.across;
  const y = 60 + reach.down;
  return (
    <span className="cb-arrow" aria-hidden="true">
      <svg className="cb-arrow-across" viewBox="0 0 160 28" overflow="visible">
        <path
          pathLength={1}
          d={`M80 14 C ${80 + reach.across * 0.3} 12, ${80 + reach.across * 0.7} 16, ${x} 14 M${x - 11} 6 L${x} 14 L${x - 11} 22`}
        />
      </svg>
      <svg className="cb-arrow-down" viewBox="0 0 28 120" overflow="visible">
        <path
          pathLength={1}
          d={`M14 60 C 12 ${60 + reach.down * 0.3}, 16 ${60 + reach.down * 0.7}, 14 ${y} M6 ${y - 11} L14 ${y} L22 ${y - 11}`}
        />
      </svg>
    </span>
  );
}

// The chalk ring round the paper that took the clash.
function Ring() {
  return (
    <svg className="cb-ring" viewBox="0 0 440 200" preserveAspectRatio="none" aria-hidden="true">
      <path
        vectorEffect="non-scaling-stroke"
        d="M150 6 C 250 2, 360 3, 404 8 C 428 11, 435 24, 436 50 C 438 100, 437 140, 432 170 C 428 190, 410 195, 380 196 C 280 199, 150 198, 60 194 C 30 193, 8 186, 6 160 C 3 120, 4 70, 8 36 C 11 14, 26 7, 60 6 C 100 4, 140 5, 200 7"
      />
    </svg>
  );
}

// ---- The screen ----------------------------------------------------------------

export default function ReviewScreen(
  props: { roundId: string; sample?: undefined } | { roundId?: undefined; sample: SampleInput },
) {
  const router = useRouter();
  const sample = props.sample ?? null;
  const isSample = sample !== null;
  const id = props.roundId ?? "";

  // Sample data is there from the first paint; a coach's round is read below.
  const [first] = useState(() => {
    if (!sample) return null;
    const data = sampleLoaded(sample);
    return { data, form: startingForm(data, true) };
  });

  const [loadState, setLoadState] = useState<"loading" | "ok" | "notfound" | "error">(
    first ? "ok" : "loading",
  );
  const [round, setRound] = useState<ReviewRound | null>(first?.data.round ?? null);
  const [speeches, setSpeeches] = useState<ReviewSpeech[]>(first?.data.speeches ?? []);
  const [words, setWords] = useState<Word[]>(first?.data.words ?? []);
  const [userId, setUserId] = useState<string | null>(null);

  // What the coach is typing. Never thrown away on a failed save.
  const [scores, setScores] = useState<Record<number, Record<ScoreKind, string>>>(
    first?.form.scores ?? {},
  );
  const [feedback, setFeedback] = useState<Record<number, Feedback>>(first?.form.feedback ?? {});
  const [decision, setDecision] = useState(first?.form.decision ?? "");
  const [dissent, setDissent] = useState(first?.form.dissent ?? "");
  // The dissent part shows only if the round came with one.
  const [hasDissent, setHasDissent] = useState((first?.form.dissent ?? "").trim() !== "");
  const [teamFb, setTeamFb] = useState<Record<Side, string>>(
    first?.form.teamFb ?? { prop: "", opp: "" },
  );
  const [ticked, setTicked] = useState(false);
  // True when a score or call change has just cleared the tick.
  const [tickCleared, setTickCleared] = useState(false);

  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // The player: one recording for the whole page.
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signed = useRef<{ url: string; at: number } | null>(null);
  const [player, setPlayer] = useState<{ label: string; ms: number } | null>(null);
  const [playError, setPlayError] = useState(false);

  function apply(data: Loaded) {
    if (data.state !== "ok") {
      setLoadState(data.state);
      return;
    }
    const form = startingForm(data, false);
    setRound(data.round);
    setSpeeches(data.speeches);
    setWords(data.words);
    setUserId(data.userId);
    setScores(form.scores);
    setFeedback(form.feedback);
    setDecision(form.decision);
    setDissent(form.dissent);
    setHasDissent(form.dissent.trim() !== "");
    setTeamFb(form.teamFb);
    setTicked(false);
    setLoadState("ok");
  }

  useEffect(() => {
    if (isSample) return;
    let alive = true;
    fetchRound(id).then((data) => {
      if (alive) apply(data);
    });
    return () => {
      alive = false;
    };
  }, [id, isSample]);

  // Can this round's recording be played? A sample: when it has an address.
  // A coach's round: one recording, still there (it is deleted on approve,
  // reject, cancel and delete), so only while the draft is open.
  const canPlay = isSample
    ? !!sample?.audioUrl
    : !!round && round.upload_mode === "one" && EDITABLE.includes(round.status) && !!userId;
  const audioPath = userId && id ? `${userId}/${id}/full` : "";

  // Sign the link ahead of time, so the first tap plays at once (phones only
  // let a page start sound straight after a tap).
  useEffect(() => {
    if (isSample || !canPlay || !audioPath) return;
    let alive = true;
    signLink(audioPath).then((link) => {
      if (alive && link) signed.current = link;
    });
    return () => {
      alive = false;
    };
  }, [isSample, canPlay, audioPath]);

  // Stop the sound when the page closes.
  useEffect(() => {
    const ref = audioRef;
    return () => ref.current?.pause();
  }, []);

  const wordIndex = useMemo(() => indexWords(words), [words]);

  // Every quote's place in the recording, worked out once per round.
  const quoteMatches = useMemo(() => {
    const found = new Map<string, QuoteMatch>();
    if (!round) return found;
    const o = readJudgeOutput(round.ai_output);
    const all = [
      ...o.clashes.flatMap((c) => c.quotes),
      ...o.check_me
        .filter((c) => c.position !== null && c.quote.trim() !== "")
        .map((c) => ({ position: c.position as number, text: c.quote })),
    ];
    for (const q of all) {
      const sp = speeches.find((x) => x.position === q.position);
      found.set(
        `${q.position}|${q.text}`,
        findQuote(wordIndex, q.text, num(sp?.start_ms), num(sp?.end_ms)),
      );
    }
    return found;
  }, [round, speeches, wordIndex]);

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
        {!isSample && <p className="mt-6">{backLink}</p>}
      </>
    );
  }
  if (isEmptyOutput(round.ai_output)) {
    return (
      <>
        <h1 className="page-title">No draft yet</h1>
        {!isSample && <p className="mt-6">{backLink}</p>}
      </>
    );
  }

  // ---- What the page knows -------------------------------------------------

  const current = round;
  const out = readJudgeOutput(current.ai_output);
  const editableStatus = !isSample && EDITABLE.includes(round.status);
  const called = side(round.final_call);
  const aiCall = side(round.ai_call);
  const incomplete = editableStatus && !called;
  const canEdit = editableStatus && called !== null;
  // Scores can be changed in sample mode too; nothing is saved there.
  const scoresOn = canEdit || (isSample && called !== null);
  const approved = !isSample && round.status === "approved";
  const boxes = fixesPerSpeaker(round.settings);
  // The dissent argues against the AI's call, so it fits only while the call
  // is still the AI's. After a changed call it would argue for the new winner.
  const dissentOn = hasDissent && called !== null && called === aiCall;

  const teamName = (s: Side) => (s === "prop" ? round.prop_team : round.opp_team) ?? "";
  const other = (s: Side): Side => (s === "prop" ? "opp" : "prop");

  // A speaker's name, or in sample mode their initials (or role).
  const speakerOf = (position: number) => {
    const name = speeches.find((x) => x.position === position)?.speaker_name;
    return isSample ? initials(name) || ROLE[position] : name;
  };
  const nameFor = (position: number) => {
    const name = speakerOf(position);
    return name ? speechName(position, name) : `${position} · ${codeFor(position)}`;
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

  // Shaky spots across the round, for the line beside the confidence.
  const shakyKnown = speeches.some((s) => Array.isArray(s.shaky));
  const shakyTotal = speeches.reduce((n, s) => n + readSpots(s.shaky).length, 0);

  // ---- Saving and actions --------------------------------------------------

  async function save(): Promise<boolean> {
    if (isSample) return false;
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
        // Only while the dissent shows; a hidden one is left as it is.
        ...(dissentOn ? { final_dissent: dissent } : {}),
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
        .eq("id", sp.id ?? "")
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

  // ---- Playing the recording -------------------------------------------------

  async function playAt(ms: number, label: string) {
    setPlayError(false);
    // The address to play. A coach's link is signed again when it is close
    // to running out (that costs the phone's "straight after a tap", so the
    // player's own button may be needed once).
    let url = isSample ? (sample?.audioUrl ?? null) : freshLink(signed.current);
    if (!url && !isSample) {
      signed.current = await signLink(audioPath);
      url = signed.current?.url ?? null;
    }
    const a = audioRef.current;
    if (!url || !a) {
      setPlayError(true);
      return;
    }
    setPlayer({ label, ms });
    const t = playFromSeconds(ms);
    if (a.dataset.base === url && a.readyState >= 1) {
      a.currentTime = t;
    } else {
      a.dataset.base = url;
      // #t= starts it in the right place on browsers that read it; the
      // listener moves it there on those that don't.
      a.src = `${url}#t=${t}`;
      a.addEventListener(
        "loadedmetadata",
        () => {
          if (Math.abs(a.currentTime - t) > 1) a.currentTime = t;
        },
        { once: true },
      );
    }
    a.play().catch(() => {
      // The browser wants another tap: the player's own button is there.
    });
  }

  function closePlayer() {
    audioRef.current?.pause();
    setPlayer(null);
  }

  // A time in the recording: a play button while the recording is there,
  // plain words once it has been deleted.
  function timeAt(ms: number, label: string) {
    const at = formatTime(ms);
    if (!canPlay) {
      return (
        <span className="qat">
          At <span className="tabular-nums">{at}</span>
        </span>
      );
    }
    return (
      <button
        type="button"
        className="btn btn-secondary qplay"
        onClick={() => playAt(ms, label)}
        aria-label={`Play ${label} from ${formatTime(Math.max(0, ms - 1000))}`}
      >
        <PlayIcon />
        <span className="tabular-nums">{at}</span>
      </button>
    );
  }

  // Under a quote: its time, or a warning, or nothing (no times to search).
  function quotePlace(position: number, text: string) {
    const m = quoteMatches.get(`${position}|${text}`);
    if (!m || m.kind === "no_times") return null;
    if (m.kind === "not_found") {
      return (
        <Warning boxed={false} className="qmiss">
          <p>{NOT_WORD_FOR_WORD}</p>
        </Warning>
      );
    }
    return timeAt(m.startMs, nameFor(position));
  }

  // ---- The page --------------------------------------------------------------

  const box = "field";
  const heading = "section-title";

  // A text the coach can edit, or, where it can't be changed, plain reading
  // on paper. Left out when there is nothing to read.
  function textBox(opts: {
    label: ReactNode;
    value: string;
    rows: number;
    editable: boolean;
    onChange: (v: string) => void;
    hint?: string;
  }) {
    if (opts.editable) {
      return (
        <label className="flex min-w-0 flex-col gap-2">
          <span className="label">{opts.label}</span>
          {opts.hint && <span className="hint max-w-[65ch]">{opts.hint}</span>}
          <textarea
            rows={opts.rows}
            value={opts.value}
            onChange={(e) => opts.onChange(e.target.value)}
            className={box}
          />
        </label>
      );
    }
    if (!opts.value.trim()) return null;
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <p className="label">{opts.label}</p>
        {opts.hint && <p className="hint max-w-[65ch]">{opts.hint}</p>}
        <div className="paper whitespace-pre-wrap break-words">{opts.value}</div>
      </div>
    );
  }

  const ignored = out.flags.ignored_instructions;
  const otherFlags: { title: string; items: unknown[] }[] = [
    { title: "Parts that were hard to make out", items: out.flags.unclear },
    { title: "Urdu that was skipped", items: out.flags.urdu_skipped },
    { title: "Timing", items: out.flags.timing },
    { title: "Speaker labels that were changed", items: out.flags.label_changes },
  ].filter((f) => f.items.length > 0);

  return (
    <div className={`review ${player ? "review-playing" : ""}`}>
      <header className="review-block">
        {isSample ? (
          <span className="sample-tag self-start">Sample</span>
        ) : (
          <h1 className="page-title">Review the draft</h1>
        )}
        {round.motion && <p className="lead break-words">{round.motion}</p>}
        {!isSample && <p>{backLink}</p>}

        {!isSample && !editableStatus && (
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
            <>
              <Verdict
                side={called}
                propName={teamName("prop")}
                oppName={teamName("opp")}
                seenKey={isSample ? "sample" : id}
              />
              <p className="review-call">
                <span>The call:</span> <TeamName side={called} name={teamName(called)} />
              </p>
            </>
          )
        )}
        {(round.ai_confidence || shakyKnown) && (
          <div className="conf-row">
            {round.ai_confidence && <Confidence level={round.ai_confidence} label={CONFIDENCE_LABEL} />}
            {shakyKnown && <p className="hint conf-shaky">{shakyCount(shakyTotal)}</p>}
          </div>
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

      {/* The clashes, as a two-sided board: Prop's case on the left, Opp's
          on the right, the result between them. ClashBoard moves them. */}
      {out.clashes.length > 0 && (
        <section className="review-block">
          <h2 className={heading}>The clashes</h2>
          <ClashBoard count={out.clashes.length}>
            {out.clashes.map((c, i) => {
              const m = c.margin.trim().toLowerCase();
              const margin = MARGINS.includes(m) ? m : "";
              const facts = (c.winner || c.margin) && (
                <p className="clash-facts cb-facts">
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
              );
              const caseFor = (s: Side) => {
                const text = s === "prop" ? c.prop_case : c.opp_case;
                return (
                  <div className={`cb-side cb-${s}`}>
                    {text && (
                      <div className={`paper case case-${s} cb-paper`}>
                        <p>
                          <TeamName side={s} name={`${teamName(s)}'s case`} />
                        </p>
                        <p>{text}</p>
                      </div>
                    )}
                    {text && c.winner === s && <Ring />}
                  </div>
                );
              };
              return (
                <div
                  key={i}
                  className="clash cb-row"
                  data-winner={c.winner ?? undefined}
                >
                  <h3 className="item-title">
                    {i + 1}. {c.title || "Clash"}
                  </h3>
                  {out.deciding_clash === i + 1 && <p className="clash-tag">Deciding clash</p>}
                  {c.prop_case || c.opp_case ? (
                    <div className="cb">
                      {caseFor("prop")}
                      <div className="cb-mid">
                        <p className="cb-v" aria-hidden="true">
                          v
                        </p>
                        {c.winner && <Arrow margin={margin} />}
                        {facts}
                      </div>
                      {caseFor("opp")}
                    </div>
                  ) : (
                    facts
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
                          <SpeechTag position={q.position} name={speakerOf(q.position)} inline />
                          <p>“{q.text}”</p>
                          {quotePlace(q.position, q.text)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </ClashBoard>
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
                    <SpeechTag position={c.position} name={speakerOf(c.position)} inline />
                  </p>
                )}
                {c.quote && <p>“{c.quote}”</p>}
                {c.quote && c.position !== null && quotePlace(c.position, c.quote)}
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
          const heard = num(sp.heard);
          const shaky = readSpots(sp.shaky);
          const urdu = readSpots(sp.urdu);
          const tag = nameFor(p);
          return (
            <div key={sp.id ?? p} className="speech">
              <h3 className="m-0">
                <SpeechTag position={p} name={speakerOf(p)} pinned />
              </h3>

              {heard !== null && (
                <div className="heard">
                  <p className="m-0">{heardLine(String(Math.round(Math.min(100, Math.max(0, heard)))))}</p>
                  <span className="heard-bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, Math.max(0, heard))}%` }} />
                  </span>
                </div>
              )}

              <div className="scores">
                {(["content", "strategy"] as ScoreKind[]).map((kind) => (
                  <label key={kind} className="flex flex-col gap-2">
                    <span className="label">{capital(kind)}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={scores[p]?.[kind] ?? ""}
                      readOnly={!scoresOn}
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

              {canEdit ? (
                <>
                  {textBox({
                    label: "What worked",
                    value: fb.worked,
                    rows: 3,
                    editable: true,
                    onChange: (v) => setFb(p, { worked: v }),
                  })}
                  {fb.fixes.map((fix, i) => (
                    <div key={i} className="contents">
                      {textBox({
                        label: `Fix ${fb.fixes.length > 1 ? i + 1 : ""}`,
                        value: fix,
                        rows: 3,
                        editable: true,
                        onChange: (v) =>
                          setFb(p, { fixes: fb.fixes.map((x, j) => (j === i ? v : x)) }),
                      })}
                    </div>
                  ))}
                  {textBox({
                    label: "For next round",
                    value: fb.next_round,
                    rows: 3,
                    editable: true,
                    onChange: (v) => setFb(p, { next_round: v }),
                  })}
                </>
              ) : (
                // Where it can't be changed: the speaker's feedback on one paper.
                hasFeedback(fb) && (
                  <div className="paper speech-paper break-words">
                    {fb.worked.trim() && (
                      <>
                        <h4>What worked</h4>
                        <p className="whitespace-pre-wrap">{fb.worked}</p>
                      </>
                    )}
                    {fb.fixes
                      .filter((x) => x.trim())
                      .map((fix, i, all) => (
                        <div key={i}>
                          <h4>Fix {all.length > 1 ? i + 1 : ""}</h4>
                          <p className="whitespace-pre-wrap">{fix}</p>
                        </div>
                      ))}
                    {fb.next_round.trim() && (
                      <>
                        <h4>For next round</h4>
                        <p className="whitespace-pre-wrap">{fb.next_round}</p>
                      </>
                    )}
                  </div>
                )
              )}

              {shaky.length > 0 && (
                <div className="spots">
                  <p className="label">{SHAKY_TITLE}</p>
                  <p className="hint max-w-[65ch]">{SHAKY_HINT}</p>
                  <ul className="spot-list">
                    {shaky.map((s, i) => (
                      <li key={i}>
                        {s.start !== null && timeAt(s.start, tag)}
                        <p className="m-0 break-words">“{s.text}”</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {urdu.length > 0 && (
                <div className="spots">
                  <p className="label flex flex-wrap items-center gap-3">
                    Urdu <span className="not-credited">{NOT_CREDITED}</span>
                  </p>
                  <p className="hint max-w-[65ch]">{URDU_HINT}</p>
                  <ul className="spot-list">
                    {urdu.map((s, i) => (
                      <li key={i}>
                        {s.start !== null && timeAt(s.start, tag)}
                        <p lang="ur" dir="rtl" className="urdu">
                          {s.text}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {approved && hasFeedback(fb) && (
                <div className="flex flex-col items-start gap-2">
                  <a
                    href={whatsappLink(whatsappText({ tag, motion: round.motion, feedback: fb }))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    {SEND_WHATSAPP}
                  </a>
                  <p className="hint max-w-[65ch]">{WHATSAPP_HINT}</p>
                </div>
              )}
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
        {scoresOn && called && gap !== null && needsTick && (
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
        {scoresOn && called && gap !== null && impossible && (
          <Warning role="alert">
            <p>{impossibleGap(teamName(other(called)), formatNumber(gap))}</p>
          </Warning>
        )}
      </section>

      {/* Decision text, the dissent and team feedback */}
      <section className="review-block">
        <h2 className={heading}>The decision</h2>
        <div className="grid gap-6 lg:grid-cols-2">
          {textBox({
            label: "Decision text",
            value: decision,
            rows: 12,
            editable: canEdit,
            onChange: setDecision,
          })}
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
        {dissentOn && (
          <div className="dissent">
            {textBox({
              label: DISSENT_TITLE,
              hint: DISSENT_HINT,
              value: dissent,
              rows: 8,
              editable: canEdit,
              onChange: setDissent,
            })}
          </div>
        )}
        <Stage
          prop={textBox({
            label: (
              <>
                Feedback for <TeamName side="prop" name={teamName("prop")} />
              </>
            ),
            value: teamFb.prop,
            rows: 5,
            editable: canEdit,
            onChange: (v) => setTeamFb((prev) => ({ ...prev, prop: v })),
          })}
          opp={textBox({
            label: (
              <>
                Feedback for <TeamName side="opp" name={teamName("opp")} />
              </>
            ),
            value: teamFb.opp,
            rows: 5,
            editable: canEdit,
            onChange: (v) => setTeamFb((prev) => ({ ...prev, opp: v })),
          })}
        />
      </section>

      {isSample && (
        <section className="review-block mb-6" aria-label="About this sample">
          <p className="note-box">{SAMPLE_NOTE}</p>
        </section>
      )}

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

      {/* The player: fixed to the bottom while a quote or a spot plays */}
      {(canPlay || playError) && (
        <div className={`player ${player || playError ? "is-open" : ""}`} aria-hidden={!player && !playError}>
          {playError && (
            <Warning role="alert" boxed={false}>
              <p>{PLAY_FAILED}</p>
            </Warning>
          )}
          {player && (
            <p className="player-say" role="status">
              {PLAYING(player.label, formatTime(Math.max(0, player.ms - 1000)))}
            </p>
          )}
          <div className="player-row">
            {canPlay && (
              <audio ref={audioRef} controls preload="none" className="player-audio" />
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                closePlayer();
                setPlayError(false);
              }}
            >
              {CLOSE_PLAYER}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
