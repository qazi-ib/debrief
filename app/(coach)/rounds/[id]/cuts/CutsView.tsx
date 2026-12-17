"use client";

// The cuts page: /rounds/[id]/cuts. Build Plan v3.1, section 8, step 4.
//
// A one-recording round waits at cuts_ready until the coach checks where each
// of the 8 speeches starts and ends. This page shows the whole recording as a
// timeline (its shape is how many words fall in each 5 seconds), with the 8
// speeches laid on it: Prop above the line, Opp below. Each edge can be
// dragged with a mouse or a finger, moved by the 1 and 5 second buttons under
// it, or moved from the keyboard. Speeches never overlap or change order.
//
// Reads rounds (status, cuts, cuts_note, motion, prop_team, opp_team),
// speeches (position, speaker_name) and round_transcripts (duration_ms,
// words). Writes nothing itself: "Judge this debate" sends all 8 cuts to
// /api/cuts (n8n), then goes to /rounds/[id]. The coach's changes are kept in
// this browser until they are sent, so a failed send or a refresh loses
// nothing. "Start over" puts the AI's cuts back.
//
// The recording plays from a signed link to the private audio bucket,
// {user id}/{round id}/full, 5 seconds from a speech's start.

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { supabase } from "@/lib/supabase";
import { codeFor, sideOf, type Side } from "@/lib/positions";
import {
  BAD_CUTS,
  BIN_MS,
  SHORT_MS,
  clock,
  evenCuts,
  inOrder,
  joinWords,
  moveEdge,
  parseCuts,
  parseWords,
  recordingLength,
  sameCuts,
  sendCuts,
  snap,
  spokenLength,
  wordsAround,
  wordsIn,
  wordsPerBin,
  type Cut,
  type Edge,
  type Word,
} from "@/lib/cuts";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import SpeechTag from "@/components/ui/SpeechTag";
import TeamName from "@/components/ui/TeamName";
import Warning, { WarnIcon } from "@/components/ui/Warning";
import "./cuts.css";

// ---- Words -----------------------------------------------------------------------

// The coach's brief for this page (Build Plan v3.1, section 8, step 4).
const JUDGE = "Judge this debate";
const START_OVER = "Start over";

// TODO: wording. Not in WORDING.md: the cuts page, written in its voice.
const TITLE = "Check the cuts";
const INTRO =
  "Debrief found where each speech starts and ends. Drag an edge, or use the buttons under each speech, until every speech is right. Then judge the debate.";
const LEGEND = "Prop speeches sit above the line, Opp speeches below it.";
const IDLE_READOUT = "Drag an edge to see the time and the words at that point.";
const SENDING = "Sending…";
const STARTED_OVER = "The AI's cuts are back.";
const KEPT = "Your changes from last time are still here.";
const SHORT = "Under 30 seconds. Check where it starts and ends.";
const NO_WORDS = "No words in this part. Check where it starts and ends.";
const NO_TRANSCRIPT =
  "We couldn't load the written-out recording, so the words and the shape are missing. You can still move the cuts.";
const NO_CUTS =
  "The AI couldn't find the speeches, so the recording is split into 8 equal parts. Move each edge to where the speech really starts and ends.";
const PLAY = "Play the first 5 seconds";
const STOP = "Stop";
const PLAY_ERROR = "We couldn't play the recording. Try again.";
const ZOOM_IN = "Zoom in";
const ZOOM_OUT = "Zoom out";
const BACK = "Back to the round";
const NOT_FOUND = "Round not found";
const NOT_FOUND_TEXT = "This round isn't in your account.";
const YOUR_ROUNDS = "Your rounds";
const NOT_NOW_TITLE = "No cuts to check";
const NOT_NOW =
  "This round isn't waiting for its cuts to be checked. The round page shows where it is.";
const LOAD_ERROR = "We couldn't load this round. Check your connection, then try again.";
const TRY_AGAIN = "Try again";
const SIGN_IN = "Sign in";
const LOADING = "Loading the recording…";
const LENGTH = "Length";
const STARTS = "Starts";
const ENDS = "Ends";
const STARTS_AT = "Starts at";
const ENDS_AT = "Ends at";

const EDGE_WORD: Record<Edge, string> = { start: "start", end: "end" };
const SIDE_LABEL: Record<Side, string> = { prop: "Prop", opp: "Opp" };

const STEPS = [
  { ms: -5000, text: "−5 s", say: "5 seconds earlier" },
  { ms: -1000, text: "−1 s", say: "1 second earlier" },
  { ms: 1000, text: "+1 s", say: "1 second later" },
  { ms: 5000, text: "+5 s", say: "5 seconds later" },
];

// How far the timeline can be stretched, as times its own width.
const ZOOMS = [1, 3, 8];
// A finger or mouse this close to an edge (in px) picks it up.
const GRAB_PX = 30;
// A block narrower than this (in px) shows no code inside it.
const LABEL_PX = 40;
// A signed link lasts an hour; sign again after 50 minutes.
const SIGNED_FOR_MS = 50 * 60 * 1000;
const PLAY_MS = 5000;

type Round = {
  status: string;
  cuts: unknown;
  cuts_note: string | null;
  motion: string | null;
  prop_team: string | null;
  opp_team: string | null;
};

type Loaded = {
  round: Round;
  names: Record<number, string>;
  words: Word[];
  duration: number;
  bins: number[];
  aiCuts: Cut[];
  aiFound: boolean;
  transcriptMissing: boolean;
};

type Notice = { kind: "signin" | "plain"; message: string };
type Spot = { position: number; edge: Edge };

const draftKey = (id: string) => `debrief:cuts:${id}`;

function readDraft(id: string, aiCuts: Cut[]): Cut[] | null {
  try {
    const raw = window.localStorage.getItem(draftKey(id));
    if (!raw) return null;
    const saved = JSON.parse(raw) as { ai?: unknown; cuts?: unknown };
    const ai = parseCuts(saved.ai);
    const cuts = parseCuts(saved.cuts);
    // Only if the AI's cuts are the ones the coach started from.
    if (!ai || !cuts || !sameCuts(ai, aiCuts) || !inOrder(cuts)) return null;
    return cuts;
  } catch {
    return null;
  }
}

function writeDraft(id: string, aiCuts: Cut[], cuts: Cut[]) {
  try {
    if (sameCuts(aiCuts, cuts)) window.localStorage.removeItem(draftKey(id));
    else window.localStorage.setItem(draftKey(id), JSON.stringify({ ai: aiCuts, cuts }));
  } catch {
    // No localStorage (private mode, blocked): the page still keeps them.
  }
}

function clearDraft(id: string) {
  try {
    window.localStorage.removeItem(draftKey(id));
  } catch {
    // Nothing to do.
  }
}

function edgeMs(cut: Cut, edge: Edge): number {
  return edge === "start" ? cut.start_ms : cut.end_ms;
}

// A tick on the time line every so often, at least 72 px apart.
const TICK_STEPS = [30, 60, 120, 300, 600, 900, 1200, 1800].map((s) => s * 1000);
function tickStep(duration: number, widthPx: number): number {
  for (const step of TICK_STEPS) {
    if ((step / duration) * widthPx >= 72) return step;
  }
  return TICK_STEPS[TICK_STEPS.length - 1];
}

// The shape of the recording as one path, mirrored around the middle line.
// x runs over the bins, y from 0 to 100 with the line at 50.
function shapePath(bins: number[]): string {
  const most = Math.max(1, ...bins);
  const parts: string[] = [];
  bins.forEach((n, i) => {
    if (!n) return;
    const h = Math.max(2, (n / most) * 46);
    parts.push(`M${i + 0.12} ${50 - h}h0.76v${h * 2}h-0.76z`);
  });
  return parts.join("");
}

// A signed link to the recording, kept for 50 minutes of its hour.
type SignedLink = { url: string; at: number } | null;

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
    <svg className="cut-play-icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 2.5v11l9-5.5z" fill="currentColor" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg className="cut-play-icon" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3.5" y="3.5" width="9" height="9" fill="currentColor" />
    </svg>
  );
}

// One side's band of the timeline: its speeches as blocks, and a grip on
// each edge. Prop's band sits above the middle line, Opp's below it.
function Band({
  side,
  cuts,
  duration,
  trackPx,
  drag,
  onDown,
  onMove,
  onUp,
  onKey,
  onSpot,
}: {
  side: Side;
  cuts: Cut[];
  duration: number;
  trackPx: number;
  drag: Spot | null;
  onDown: (e: ReactPointerEvent<HTMLElement>, position: number, edge: Edge) => void;
  onMove: (e: ReactPointerEvent<HTMLElement>) => void;
  onUp: () => void;
  onKey: (e: ReactKeyboardEvent<HTMLElement>, position: number, edge: Edge) => void;
  onSpot: (spot: Spot) => void;
}) {
  const pct = (ms: number) => `${(ms / duration) * 100}%`;
  const mine = cuts.filter((c) => sideOf(c.position) === side);
  return (
    <div className={`cut-band cut-band-${side}`}>
      {mine.map((c) => {
        const short = c.end_ms - c.start_ms < SHORT_MS;
        // Too narrow for its code: the band, its colour and its card name it.
        const roomy = ((c.end_ms - c.start_ms) / duration) * trackPx >= LABEL_PX;
        return (
          <div
            key={c.position}
            className={`cut-block side-${side} ${short ? "is-short" : ""}`}
            style={{ left: pct(c.start_ms), width: pct(c.end_ms - c.start_ms) }}
            aria-hidden="true"
          >
            {roomy && (
              <span className="cut-block-label">
                {short && <WarnIcon className="cut-block-warn" />}
                {codeFor(c.position)}
              </span>
            )}
          </div>
        );
      })}
      {mine.flatMap((c) =>
        (["start", "end"] as Edge[]).map((edge) => {
          const at = edgeMs(c, edge);
          const active = drag?.position === c.position && drag.edge === edge;
          return (
            <div
              key={`${c.position}-${edge}`}
              role="slider"
              tabIndex={0}
              aria-label={`${c.position} · ${codeFor(c.position)} ${EDGE_WORD[edge]}`}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration / 1000)}
              aria-valuenow={Math.round(at / 1000)}
              aria-valuetext={clock(at)}
              aria-orientation="horizontal"
              className={`cut-handle cut-handle-${edge} side-${side} ${active ? "is-active" : ""}`}
              style={{ left: pct(at) }}
              onPointerDown={(e) => onDown(e, c.position, edge)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onLostPointerCapture={onUp}
              onKeyDown={(e) => onKey(e, c.position, edge)}
              onFocus={() => onSpot({ position: c.position, edge })}
            />
          );
        }),
      )}
    </div>
  );
}

// ---- The page --------------------------------------------------------------------

export default function CutsView() {
  const params = useParams<{ id: string }>();
  const id = typeof params?.id === "string" ? params.id : "";
  const router = useRouter();

  const [state, setState] = useState<"loading" | "ok" | "notfound" | "error" | "notnow">("loading");
  const [data, setData] = useState<Loaded | null>(null);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [loadTick, setLoadTick] = useState(0);

  // The timeline
  const [zoom, setZoom] = useState(0);
  const [drag, setDrag] = useState<Spot | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [widthPx, setWidthPx] = useState(320);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  // Sending
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [startedOver, setStartedOver] = useState(false);

  // Playing
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const signed = useRef<SignedLink>(null);
  const stopAt = useRef(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [playError, setPlayError] = useState<number | null>(null);

  // ---- Loading -------------------------------------------------------------------

  useEffect(() => {
    if (!id) return;
    let alive = true;

    async function load() {
      try {
        const { data: s } = await supabase.auth.getSession();
        const uid = s.session?.user?.id ?? null;
        const [r, sp, t] = await Promise.all([
          supabase
            .from("rounds")
            .select("status, cuts, cuts_note, motion, prop_team, opp_team")
            .eq("id", id)
            .maybeSingle(),
          supabase
            .from("speeches")
            .select("position, speaker_name")
            .eq("round_id", id)
            .order("position"),
          supabase
            .from("round_transcripts")
            .select("duration_ms, words")
            .eq("round_id", id)
            .maybeSingle(),
        ]);
        if (!alive) return;

        if (r.error) {
          // A malformed id reads the same as another coach's round.
          setState(r.error.code === "22P02" ? "notfound" : "error");
          return;
        }
        if (!r.data) {
          setState("notfound");
          return;
        }
        const round = r.data as unknown as Round;
        if (round.status !== "cuts_ready") {
          setData(null);
          setState("notnow");
          return;
        }

        const names: Record<number, string> = {};
        if (!sp.error && Array.isArray(sp.data)) {
          for (const row of sp.data as { position: unknown; speaker_name: unknown }[]) {
            if (typeof row.position === "number" && typeof row.speaker_name === "string") {
              names[row.position] = row.speaker_name.trim();
            }
          }
        }

        const transcript = !t.error && t.data ? (t.data as Record<string, unknown>) : null;
        const words = parseWords(transcript?.words);
        const found = parseCuts(round.cuts);
        const duration = recordingLength(transcript?.duration_ms, words, found);
        const aiCuts = found ?? evenCuts(duration);
        const draft = readDraft(id, aiCuts);

        setUserId(uid);
        setData({
          round,
          names,
          words,
          duration,
          bins: wordsPerBin(words, duration),
          aiCuts,
          aiFound: found !== null,
          transcriptMissing: !transcript || words.length === 0,
        });
        setCuts(draft ?? aiCuts);
        setRestored(draft !== null);
        setState("ok");
      } catch {
        if (alive) setState("error");
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [id, loadTick]);

  // Keep the coach's changes in this browser until they are sent.
  useEffect(() => {
    if (state === "ok" && data && cuts.length === 8) writeDraft(id, data.aiCuts, cuts);
  }, [id, state, data, cuts]);

  // Sign the recording's link ahead of time, so the first tap plays at once.
  const audioPath = userId && id ? `${userId}/${id}/full` : "";
  useEffect(() => {
    if (state !== "ok" || !audioPath) return;
    let alive = true;
    signLink(audioPath).then((link) => {
      if (alive && link) signed.current = link;
    });
    return () => {
      alive = false;
    };
  }, [state, audioPath]);

  // How wide the timeline is on screen, for the time marks.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || state !== "ok") return;
    const ro = new ResizeObserver(() => setWidthPx(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [state]);

  // After a zoom, bring the edge the coach was on into view.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !data || !spot) return;
    const cut = cuts.find((c) => c.position === spot.position);
    if (!cut) return;
    const x = (edgeMs(cut, spot.edge) / data.duration) * el.scrollWidth;
    el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
    // Only when the zoom changes, not on every move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  // ---- Moving edges ----------------------------------------------------------------

  function move(position: number, edge: Edge, ms: number) {
    if (!data) return;
    setCuts((prev) => moveEdge(prev, position, edge, ms, data.duration));
    setNotice(null);
    setStartedOver(false);
  }

  function nudge(position: number, edge: Edge, by: number) {
    const cut = cuts.find((c) => c.position === position);
    if (!cut) return;
    setSpot({ position, edge });
    move(position, edge, edgeMs(cut, edge) + by);
  }

  function msAt(clientX: number): number {
    const el = trackRef.current;
    if (!el || !data) return 0;
    const rect = el.getBoundingClientRect();
    const x = Math.min(rect.width, Math.max(0, clientX - rect.left));
    return snap((x / Math.max(1, rect.width)) * data.duration);
  }

  // The edge a finger or mouse picks up: the nearest one on its side of the
  // line. Where two edges touch, the side of the finger decides.
  function pick(side: Side, clientX: number, fallback: Spot): Spot {
    const el = trackRef.current;
    if (!el || !data) return fallback;
    const pxPerMs = el.getBoundingClientRect().width / data.duration;
    const ms = msAt(clientX);
    let best = fallback;
    let bestScore = Infinity;
    for (const c of cuts) {
      if (sideOf(c.position) !== side) continue;
      for (const edge of ["start", "end"] as Edge[]) {
        const at = edgeMs(c, edge);
        let score = Math.abs(ms - at) * pxPerMs;
        if (score > GRAB_PX) continue;
        if (edge === "start" && ms < at) score += 1;
        if (edge === "end" && ms > at) score += 1;
        if (score < bestScore) {
          bestScore = score;
          best = { position: c.position, edge };
        }
      }
    }
    return best;
  }

  function onHandleDown(e: ReactPointerEvent<HTMLElement>, position: number, edge: Edge) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const target = pick(sideOf(position), e.clientX, { position, edge });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Nothing to do: the move still works while the finger stays on it.
    }
    setDrag(target);
    setSpot(target);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  }

  function onHandleMove(e: ReactPointerEvent<HTMLElement>) {
    if (!drag) return;
    move(drag.position, drag.edge, msAt(e.clientX));
  }

  function onHandleUp() {
    setDrag(null);
  }

  function onHandleKey(e: ReactKeyboardEvent<HTMLElement>, position: number, edge: Edge) {
    const big = e.shiftKey ? 5000 : 1000;
    const by: Record<string, number> = {
      ArrowLeft: -big,
      ArrowDown: -big,
      ArrowRight: big,
      ArrowUp: big,
      PageDown: -5000,
      PageUp: 5000,
    };
    if (!(e.key in by)) return;
    e.preventDefault();
    nudge(position, edge, by[e.key]);
  }

  // ---- Playing ---------------------------------------------------------------------

  async function play(position: number) {
    const a = audioRef.current;
    const cut = cuts.find((c) => c.position === position);
    if (!a || !cut) return;
    setPlayError(null);
    if (playing === position) {
      a.pause();
      setPlaying(null);
      return;
    }
    let url = freshLink(signed.current);
    if (!url) {
      signed.current = await signLink(audioPath);
      url = signed.current?.url ?? null;
    }
    if (!url) {
      setPlayError(position);
      return;
    }
    const from = cut.start_ms / 1000;
    stopAt.current = from + PLAY_MS / 1000;
    if (a.dataset.base === url && a.readyState >= 1) {
      a.currentTime = from;
    } else {
      a.dataset.base = url;
      // #t= starts it in the right place on browsers that read it; the
      // listener moves it there on those that don't.
      a.src = `${url}#t=${from}`;
      a.addEventListener(
        "loadedmetadata",
        () => {
          if (Math.abs(a.currentTime - from) > 0.5) a.currentTime = from;
        },
        { once: true },
      );
    }
    setPlaying(position);
    a.play().catch(() => {
      setPlaying(null);
      setPlayError(position);
    });
  }

  function onTimeUpdate() {
    const a = audioRef.current;
    if (a && playing !== null && a.currentTime >= stopAt.current) {
      a.pause();
      setPlaying(null);
    }
  }

  // ---- Sending ---------------------------------------------------------------------

  async function judge() {
    if (busyRef.current || !data) return;
    setNotice(null);
    setStartedOver(false);
    if (!inOrder(cuts)) {
      setNotice({ kind: "plain", message: BAD_CUTS });
      return;
    }
    busyRef.current = true;
    setBusy(true);
    audioRef.current?.pause();
    const result = await sendCuts(id, cuts);
    if (result.ok) {
      clearDraft(id);
      router.push(`/rounds/${id}`);
      return;
    }
    // The coach's changes stay on the page and in this browser.
    setNotice({ kind: result.kind, message: result.message });
    busyRef.current = false;
    setBusy(false);
  }

  function startOver() {
    if (!data) return;
    setCuts(data.aiCuts);
    setNotice(null);
    setRestored(false);
    setStartedOver(true);
    setSpot(null);
  }

  // ---- What the page shows ---------------------------------------------------------

  if (!id || state === "notfound") {
    return (
      <EmptyState title={NOT_FOUND} action={{ href: "/rounds", label: YOUR_ROUNDS }}>
        {NOT_FOUND_TEXT}
      </EmptyState>
    );
  }

  if (state === "loading") {
    return (
      <div className="cuts-page">
        <h1 className="page-title">{TITLE}</h1>
        <Loading label={LOADING} shape="blocks" count={2} className="mt-8" />
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="cuts-page">
        <h1 className="page-title">{TITLE}</h1>
        <Warning role="alert" className="mt-6">
          <p>{LOAD_ERROR}</p>
        </Warning>
        <div className="actions mt-6">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setState("loading");
              setLoadTick((n) => n + 1);
            }}
          >
            {TRY_AGAIN}
          </button>
          <Link href={`/rounds/${id}`} className="btn btn-secondary">
            {BACK}
          </Link>
        </div>
      </div>
    );
  }

  if (state === "notnow" || !data) {
    return (
      <EmptyState title={NOT_NOW_TITLE} action={{ href: `/rounds/${id}`, label: BACK }}>
        {NOT_NOW}
      </EmptyState>
    );
  }

  const { round, names, words, duration, bins } = data;
  const zoomTimes = ZOOMS[zoom];
  const step = tickStep(duration, widthPx * zoomTimes);
  const ticks: number[] = [];
  for (let t = 0; t <= duration; t += step) ticks.push(t);
  const pct = (ms: number) => `${(ms / duration) * 100}%`;
  const changed = !sameCuts(cuts, data.aiCuts);
  const shown = drag ?? spot;
  const shownCut = shown ? cuts.find((c) => c.position === shown.position) : undefined;
  const shownMs = shownCut && shown ? edgeMs(shownCut, shown.edge) : null;
  const around = shownMs !== null ? wordsAround(words, shownMs, 5) : null;

  return (
    <div className="cuts-page">
      <header className="cuts-head">
        <h1 className="page-title">{TITLE}</h1>
        {round.motion?.trim() && <p className="cuts-motion">{round.motion}</p>}
        <p className="cuts-teams">
          <TeamName side="prop" name={round.prop_team} />
          <span className="cuts-v" aria-hidden="true">
            v
          </span>
          <TeamName side="opp" name={round.opp_team} />
        </p>
      </header>

      {round.cuts_note?.trim() && (
        <div className="note-box cuts-note">
          <p>{round.cuts_note}</p>
        </div>
      )}
      {!data.aiFound && (
        <Warning className="mt-4">
          <p>{NO_CUTS}</p>
        </Warning>
      )}
      {data.transcriptMissing && (
        <Warning className="mt-4">
          <p>{NO_TRANSCRIPT}</p>
        </Warning>
      )}

      <p className="cuts-intro">{INTRO}</p>
      {restored && <p className="cuts-quiet">{KEPT}</p>}

      {/* ---- The timeline ---- */}
      <section className="cuts-timeline" aria-label="Timeline of the recording">
        <div className="cuts-tools">
          <p className="cuts-legend">
            <span className="side-prop">Prop ▲</span> <span className="side-opp">Opp ▼</span>{" "}
            {LEGEND}
          </p>
          <div className="cuts-zoom">
            <button
              type="button"
              className="btn btn-secondary cut-small"
              disabled={zoom === 0}
              onClick={() => setZoom((z) => Math.max(0, z - 1))}
            >
              {ZOOM_OUT}
            </button>
            <button
              type="button"
              className="btn btn-secondary cut-small"
              disabled={zoom === ZOOMS.length - 1}
              onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))}
            >
              {ZOOM_IN}
            </button>
          </div>
        </div>

        <div className="cuts-readout" aria-live="polite">
          {shownCut && shown && shownMs !== null ? (
            <>
              <p className="cuts-readout-head">
                <span className={`side-${sideOf(shownCut.position)}`}>
                  {shownCut.position} · {codeFor(shownCut.position)}
                </span>{" "}
                {shown.edge === "start" ? STARTS_AT : ENDS_AT}{" "}
                <span className="tabular-nums">{clock(shownMs)}</span>
              </p>
              {around && (around.before || around.after) && (
                <p className="cuts-readout-words">
                  <span className="cuts-before">
                    <span dir="ltr">{around.before ? `…${around.before}` : ""}</span>
                  </span>
                  <span className="cuts-mark" aria-label="here" />
                  <span className="cuts-after">{around.after ? `${around.after}…` : ""}</span>
                </p>
              )}
            </>
          ) : (
            <p className="cuts-readout-idle">{IDLE_READOUT}</p>
          )}
        </div>

        <div className="cuts-scroll" ref={scrollRef}>
          <div
            className={`cuts-track ${drag ? "is-dragging" : ""}`}
            style={{ width: `${zoomTimes * 100}%` }}
          >
            <div className="cuts-lane" ref={trackRef}>
              <Band
                side="prop"
                cuts={cuts}
                duration={duration}
                trackPx={widthPx * zoomTimes - 28}
                drag={drag}
                onDown={onHandleDown}
                onMove={onHandleMove}
                onUp={onHandleUp}
                onKey={onHandleKey}
                onSpot={setSpot}
              />
              <div className="cut-wave">
                {cuts.map((c) => (
                  <div
                    key={c.position}
                    className={`cut-tint cut-tint-${sideOf(c.position)}`}
                    style={{ left: pct(c.start_ms), width: pct(c.end_ms - c.start_ms) }}
                    aria-hidden="true"
                  />
                ))}
                <svg
                  className="cut-shape"
                  viewBox={`0 0 ${bins.length} 100`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d={shapePath(bins)} />
                </svg>
                <div className="cut-line" aria-hidden="true" />
              </div>
              <Band
                side="opp"
                cuts={cuts}
                duration={duration}
                trackPx={widthPx * zoomTimes - 28}
                drag={drag}
                onDown={onHandleDown}
                onMove={onHandleMove}
                onUp={onHandleUp}
                onKey={onHandleKey}
                onSpot={setSpot}
              />
              <div className="cut-axis" aria-hidden="true">
                {ticks.map((t) => (
                  <span key={t} className="cut-tick" style={{ left: pct(t) }}>
                    {clock(t)}
                  </span>
                ))}
              </div>
              {shownMs !== null && (
                <div className="cut-cursor" style={{ left: pct(shownMs) }} aria-hidden="true" />
              )}
            </div>
          </div>
        </div>
        <p className="sr-only">
          The shape shows how many words were spoken in each {BIN_MS / 1000} seconds. Each edge is a
          slider: the arrow keys move it 1 second, with Shift 5 seconds.
        </p>
      </section>

      {/* ---- One row per speech ---- */}
      <ol className="cuts-list">
        {cuts.map((c) => {
          const side = sideOf(c.position);
          const code = codeFor(c.position);
          const name = names[c.position] ?? "";
          const length = c.end_ms - c.start_ms;
          const inside = wordsIn(words, c.start_ms, c.end_ms);
          const short = length < SHORT_MS;
          const empty = !data.transcriptMissing && inside.length === 0;
          const first = joinWords(inside.slice(0, 12));
          const last = joinWords(inside.slice(-12));
          const who = `${c.position} · ${code}${name ? ` · ${name}` : ""}`;
          return (
            <li
              key={c.position}
              className={`card card-flat cut-row cut-row-${side} ${short || empty ? "is-warn" : ""}`}
            >
              <div className="cut-row-head">
                <SpeechTag position={c.position} name={name} inline />
                <span className="sr-only">{SIDE_LABEL[side]}</span>
                <p className="cut-length">
                  {LENGTH}{" "}
                  <span className="tabular-nums" aria-hidden="true">
                    {clock(length)}
                  </span>
                  <span className="sr-only">{spokenLength(length)}</span>
                </p>
              </div>

              {short && (
                <Warning boxed className="mt-3">
                  <p>{SHORT}</p>
                </Warning>
              )}
              {empty && !short && (
                <Warning boxed className="mt-3">
                  <p>{NO_WORDS}</p>
                </Warning>
              )}

              {inside.length > 0 && (
                <dl className="cut-words">
                  <div>
                    <dt>{STARTS}</dt>
                    <dd>
                      “{first}
                      {inside.length > 12 ? "…" : ""}”
                    </dd>
                  </div>
                  {inside.length > 12 && (
                    <div>
                      <dt>{ENDS}</dt>
                      <dd>“…{last}”</dd>
                    </div>
                  )}
                </dl>
              )}

              <div className="cut-play">
                <button
                  type="button"
                  className="btn btn-secondary cut-small"
                  onClick={() => play(c.position)}
                  aria-label={playing === c.position ? `${STOP} ${who}` : `${PLAY} of ${who}`}
                >
                  {playing === c.position ? <StopIcon /> : <PlayIcon />}
                  {playing === c.position ? STOP : PLAY}
                </button>
                {playError === c.position && (
                  <Warning boxed={false} role="alert">
                    <p>{PLAY_ERROR}</p>
                  </Warning>
                )}
              </div>

              <div className="cut-edges">
                {(["start", "end"] as Edge[]).map((edge) => (
                  <div
                    key={edge}
                    className="cut-edge"
                    role="group"
                    aria-label={`${who} ${EDGE_WORD[edge]}`}
                  >
                    <p className="cut-edge-at">
                      {edge === "start" ? STARTS_AT : ENDS_AT}{" "}
                      <span className="tabular-nums">{clock(edgeMs(c, edge))}</span>
                    </p>
                    <div className="cut-steps">
                      {STEPS.map((s) => (
                        <button
                          key={s.ms}
                          type="button"
                          className="btn btn-secondary cut-step"
                          onClick={() => nudge(c.position, edge, s.ms)}
                          aria-label={`Move the ${EDGE_WORD[edge]} of ${who} ${s.say}`}
                        >
                          {s.text}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </li>
          );
        })}
      </ol>

      {/* ---- Sending ---- */}
      <div className="cuts-send">
        {notice && (
          <Warning role="alert" className="mb-4">
            <p>{notice.message}</p>
            {notice.kind === "signin" && (
              <Link href="/signin" className="link mt-2 inline-block">
                {SIGN_IN}
              </Link>
            )}
          </Warning>
        )}
        {startedOver && (
          <p className="cuts-quiet mb-4" role="status">
            {STARTED_OVER}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={judge} disabled={busy}>
            {busy ? SENDING : JUDGE}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={startOver}
            disabled={busy || !changed}
          >
            {START_OVER}
          </button>
          <Link href={`/rounds/${id}`} className="link cuts-back">
            {BACK}
          </Link>
        </div>
      </div>

      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={onTimeUpdate}
        onPause={() => setPlaying(null)}
        onEnded={() => setPlaying(null)}
        className="hidden"
      />
    </div>
  );
}
