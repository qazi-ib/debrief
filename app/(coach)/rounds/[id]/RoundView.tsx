"use client";

// The round page: /rounds/[id]. PLAN.md section 5 items 1 and 6.
//
// Reads the round's status from Supabase every 5 seconds and says in plain
// words where it is. Draft rounds get Start judging. Failed rounds, rounds
// whose start broke (500 or 504), and rounds stuck in transcribing or judging
// for 10 minutes get the failure screen, with Try again (/api/start) and
// Cancel (/api/decision). The only table write is one ai_runs row when the
// 10-minute rule fires. The review page shows the draft itself.

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { speechName } from "@/lib/positions";
import { karachiDateTime } from "@/lib/time";
import { sendDecision } from "@/lib/decision";
import { sendStart } from "@/lib/start";
import DownloadPdfButton from "@/components/DownloadPdfButton";
import PlanLimitBox from "@/components/PlanLimitBox";

// TODO: wording. Every message on this page is a placeholder until WORDING.md.
const NOT_FOUND = "Round not found";
const LOADING = "Loading…";
const LOAD_ERROR = "We couldn't refresh this round. Trying again…";
const LAST_CHANGE = "Last change:";
const CLOSE_PAGE = "You can close this page and come back. We'll keep working on it.";
const WRITING = "Writing out the speeches";
const JUDGING = "Judging the round";
const STARTING = "Starting… This can take a few seconds.";
const DRAFT = "This round hasn't been sent for judging yet.";
const START = "Start judging";
const STARTING_BUTTON = "Starting…";
const READY = "Ready to review";
const NEEDS_REVIEW = "Needs full review";
const REVIEW_LINK = "Review the draft";
const APPROVED = "Approved";
const REJECTED = "Rejected";
const CANCELLED = "Cancelled. This round won't count.";
const DELETED = "Deleted";
const UNKNOWN = "We can't show this round's status right now. Refresh the page.";
const FAILED_TITLE = "This round didn't finish";
const OUR_SIDE = "Something on our side didn't work. Nothing is lost.";
const BAD_FILE_ONE =
  "Try again, or cancel this round (it won't count) and start a new one with a better file for that speech.";
const BAD_FILE_MANY =
  "Try again, or cancel this round (it won't count) and start a new one with better files for those speeches.";
const STILL_BROKEN = "We tried just now and it didn't go through. Try again in a minute.";
const TRY_AGAIN = "Try again";
const TRYING = "Trying…";
const CANCEL = "Cancel this round";
const CANCELLING = "Cancelling…";
// TODO: wording
const CANCEL_CONFIRM =
  "Cancel this round? It won't count, and you'll need to upload the files again to judge it.";
const SIGN_IN = "Sign in";
const STUCK_REASON = "no answer for 10 minutes"; // goes into ai_runs, not shown

const SPEECH_WORDS: Record<string, string> = {
  waiting: "Waiting",
  done: "Written out",
  error: "Couldn't be read",
};

// What happened when /new asked n8n to start (from ?start=). 500, 504 and 0
// (our route couldn't be reached) show the failure screen instead.
const START_WORDS: Record<string, string> = {
  "401": "You were signed out before judging could start. Sign in again. Your ballot and files are saved.",
  "409": "This round can't be started right now.",
};
const START_FALLBACK = "Judging didn't start. Your ballot and files are saved.";
const START_BROKEN = ["0", "500", "504"];

// Rounds that won't change on their own any more: stop reading every 5 seconds.
const SETTLED = ["approved", "rejected", "cancelled", "deleted"];
const RUNNING = ["transcribing", "judging"];
const STUCK_MS = 10 * 60 * 1000;
const STARTING_MS = 30 * 1000;

type Round = {
  status: string;
  status_at: string | null;
  motion: string | null;
  review_reason: string | null;
};
type Speech = { position: number; speaker_name: string; transcript_status: string | null };

type Notice =
  | { kind: "signin" | "plain"; message: string }
  // A start that broke: the failure screen's own Try again repeats it.
  | { kind: "start_broke" }
  // A cancel that broke: the failure screen's own Cancel repeats it.
  | { kind: "cancel_broke"; message: string }
  | { kind: "limit"; used: number | null; limit: number | null; resetsOn: string | null };

function isStuck(round: Round, now: number): boolean {
  if (!RUNNING.includes(round.status) || !round.status_at) return false;
  const at = Date.parse(round.status_at);
  return Number.isFinite(at) && now - at >= STUCK_MS;
}

export default function RoundView() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const start = useSearchParams().get("start");

  const [round, setRound] = useState<Round | null>(null);
  const [speeches, setSpeeches] = useState<Speech[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // The time of the last read. The 10-minute rule is checked against it.
  const [now, setNow] = useState(0);

  // Buttons
  const [busy, setBusy] = useState<null | "start" | "cancel">(null);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [upgraded, setUpgraded] = useState(false);
  const [cancelledNow, setCancelledNow] = useState(false);
  // Once the coach presses a button, ?start= from /new no longer applies.
  const [startParamUsed, setStartParamUsed] = useState(false);
  // After a 200 from /api/start: the status we started from, until it changes.
  const [startedFrom, setStartedFrom] = useState<{
    status: string;
    statusAt: string | null;
    at: number;
  } | null>(null);

  // Reads the round now, outside the 5-second rhythm.
  const reloadRef = useRef<() => void>(() => {});
  // The 10-minute rows this page has tried to write (one try per status_at).
  const stuckTried = useRef<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight = false;
    let again = false;

    // The 10-minute rule: one failed ai_runs row per round per status_at.
    // Remembered in localStorage so a reload or a second visit doesn't write
    // it again. If the write fails, the page still shows the failure screen.
    async function logStuck(statusAt: string) {
      const key = `debrief:stuck-logged:${id}:${statusAt}`;
      if (stuckTried.current.has(key)) return;
      stuckTried.current.add(key);
      try {
        if (window.localStorage.getItem(key)) return;
      } catch {
        // No localStorage (private mode, blocked). The in-page memory still
        // keeps it to one try per visit.
      }
      try {
        const { error } = await supabase.from("ai_runs").insert({
          round_id: id,
          step: "website",
          service: "n8n",
          status: "failed",
          reason: STUCK_REASON,
        });
        if (error) {
          console.error("Could not log the stuck round:", error.message);
          return;
        }
        try {
          window.localStorage.setItem(key, new Date().toISOString());
        } catch {
          // Nothing to do.
        }
      } catch (err) {
        console.error("Could not log the stuck round:", err);
      }
    }

    async function load() {
      if (inFlight) {
        again = true;
        return;
      }
      inFlight = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      let keepGoing = true;
      try {
        const [r, s] = await Promise.all([
          supabase
            .from("rounds")
            .select("status, status_at, motion, review_reason")
            .eq("id", id)
            .maybeSingle(),
          supabase
            .from("speeches")
            .select("position, speaker_name, transcript_status")
            .eq("round_id", id)
            .order("position"),
        ]);
        if (!alive) return;

        const readAt = Date.now();
        if (r.error) {
          // A malformed id reads the same as another coach's round.
          if (r.error.code === "22P02") {
            setNotFound(true);
            keepGoing = false;
          } else {
            setLoadError(true);
          }
        } else if (!r.data) {
          setNotFound(true);
          keepGoing = false;
        } else {
          const fresh = r.data as Round;
          setLoadError(false);
          setRound(fresh);
          setNow(readAt);
          if (!s.error && Array.isArray(s.data)) setSpeeches(s.data as Speech[]);
          if (SETTLED.includes(fresh.status)) keepGoing = false;
          if (isStuck(fresh, readAt) && fresh.status_at) logStuck(fresh.status_at);
        }
      } catch (err) {
        if (!alive) return;
        console.error("Could not read the round:", err);
        setLoadError(true);
      } finally {
        inFlight = false;
      }

      if (!alive) return;
      setLoaded(true);
      if (again) {
        again = false;
        load();
        return;
      }
      if (keepGoing) timer = setTimeout(load, 5000);
    }

    reloadRef.current = () => {
      load();
    };
    load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [id]);

  async function doStart(retry: boolean, from: Round) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("start");
    setNotice(null);
    setStartParamUsed(true);
    try {
      const r = await sendStart(id, retry);
      if (r.ok) {
        setStartedFrom({ status: from.status, statusAt: from.status_at, at: Date.now() });
        reloadRef.current();
      } else if (r.kind === "limit") {
        setNotice({ kind: "limit", used: r.used, limit: r.limit, resetsOn: r.resetsOn });
      } else if (r.kind === "retry") {
        setNotice({ kind: "start_broke" });
      } else {
        setNotice({ kind: r.kind, message: r.message });
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  async function doCancel() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy("cancel");
    setNotice(null);
    setStartParamUsed(true);
    try {
      const r = await sendDecision(id, "cancel");
      if (r.ok) {
        setCancelledNow(true);
        reloadRef.current();
      } else if (r.kind === "retry") {
        setNotice({ kind: "cancel_broke", message: r.message });
      } else {
        setNotice({ kind: r.kind, message: r.message });
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  if (notFound) {
    return <h1 className="text-xl font-semibold">{NOT_FOUND}</h1>;
  }

  const status = round?.status ?? "";
  const done = speeches.filter((s) => s.transcript_status === "done").length;
  const badSpeeches = speeches.filter((s) => s.transcript_status === "error");

  const stuck = round ? isStuck(round, now) : false;
  const starting =
    startedFrom !== null &&
    round !== null &&
    startedFrom.status === round.status &&
    startedFrom.statusAt === round.status_at &&
    now - startedFrom.at < STARTING_MS;
  const startBroke =
    status === "draft" &&
    ((!startParamUsed && start !== null && START_BROKEN.includes(start)) ||
      notice?.kind === "start_broke");
  const showFailure =
    round !== null &&
    !cancelledNow &&
    !starting &&
    (status === "failed" || stuck || startBroke);
  // Cancel only where the round failed or is stuck; a draft gets Start judging.
  const canCancel = status === "failed" || stuck;

  const startNote =
    status === "draft" &&
    !startParamUsed &&
    start !== null &&
    start !== "200" &&
    start !== "402" &&
    !START_BROKEN.includes(start)
      ? (START_WORDS[start] ?? START_FALLBACK)
      : "";

  const button = "rounded px-4 py-3 font-semibold disabled:opacity-60";

  function noticeBox() {
    // These two show inside the failure screen instead.
    if (!notice || notice.kind === "start_broke" || notice.kind === "cancel_broke") return null;
    if (notice.kind === "limit") {
      return (
        <div className="mt-4">
          <PlanLimitBox
            used={notice.used}
            limit={notice.limit}
            resetsOn={notice.resetsOn}
            upgraded={upgraded}
            onUpgraded={() => setUpgraded(true)}
          />
        </div>
      );
    }
    return (
      <div role="alert" className="mt-4 rounded border-2 border-red-700 p-3 text-red-700">
        <p>{notice.message}</p>
        {notice.kind === "signin" && (
          <Link href="/signin" className="mt-2 inline-block underline">
            {SIGN_IN}
          </Link>
        )}
      </div>
    );
  }

  function body(r: Round) {
    if (cancelledNow || r.status === "cancelled") {
      return <p className="text-lg font-semibold">{CANCELLED}</p>;
    }

    if (showFailure) {
      return (
        <section className="rounded border-2 border-red-700 p-3">
          <h2 className="text-lg font-semibold">{FAILED_TITLE}</h2>
          {badSpeeches.length > 0 ? (
            <>
              <ul className="mt-2 flex flex-col gap-1">
                {badSpeeches.map((s) => (
                  <li key={s.position}>
                    Speech {speechName(s.position, s.speaker_name)} couldn&apos;t be read.
                  </li>
                ))}
              </ul>
              <p className="mt-2">{badSpeeches.length > 1 ? BAD_FILE_MANY : BAD_FILE_ONE}</p>
            </>
          ) : (
            <p className="mt-2">{OUR_SIDE}</p>
          )}
          {notice?.kind === "start_broke" && (
            <p role="alert" className="mt-2 text-red-700">
              {STILL_BROKEN}
            </p>
          )}
          {notice?.kind === "cancel_broke" && (
            <p role="alert" className="mt-2 text-red-700">
              {notice.message}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => doStart(r.status !== "draft", r)}
              className={`${button} bg-black text-white`}
            >
              {busy === "start" ? TRYING : TRY_AGAIN}
            </button>
            {canCancel && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  if (window.confirm(CANCEL_CONFIRM)) doCancel();
                }}
                className={`${button} border border-red-700 text-red-700`}
              >
                {busy === "cancel" ? CANCELLING : CANCEL}
              </button>
            )}
          </div>
        </section>
      );
    }

    if (starting) {
      return (
        <>
          <p className="text-lg font-semibold">{STARTING}</p>
          <p className="mt-2">{CLOSE_PAGE}</p>
        </>
      );
    }

    switch (r.status) {
      case "draft":
        return (
          <>
            <p className="text-lg font-semibold">{DRAFT}</p>
            {startNote && (
              <p role="alert" className="mt-2 text-red-700">
                {startNote}
              </p>
            )}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => doStart(false, r)}
              className={`${button} mt-3 bg-black text-white`}
            >
              {busy === "start" ? STARTING_BUTTON : START}
            </button>
          </>
        );
      case "transcribing":
        return (
          <>
            <p className="text-lg font-semibold">
              {WRITING}: {done} of 8 done
            </p>
            <p className="mt-2">{CLOSE_PAGE}</p>
            {speeches.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1 text-sm">
                {speeches.map((s) => (
                  <li key={s.position}>
                    {speechName(s.position, s.speaker_name)}:{" "}
                    {SPEECH_WORDS[s.transcript_status ?? "waiting"] ?? SPEECH_WORDS.waiting}
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      case "judging":
        return (
          <>
            <p className="text-lg font-semibold">{JUDGING}</p>
            <p className="mt-2">{CLOSE_PAGE}</p>
          </>
        );
      case "ready":
      case "needs_review":
        return (
          <>
            <p className="text-lg font-semibold">{r.status === "ready" ? READY : NEEDS_REVIEW}</p>
            {r.status === "needs_review" && r.review_reason?.trim() && (
              <p className="mt-2 break-words">{r.review_reason}</p>
            )}
            <Link
              href={`/rounds/${id}/review`}
              className="mt-3 inline-block rounded bg-black px-4 py-3 font-semibold text-white"
            >
              {REVIEW_LINK}
            </Link>
          </>
        );
      case "approved":
        return (
          <>
            <p className="mb-3 text-lg font-semibold">{APPROVED}</p>
            <DownloadPdfButton roundId={id} status={r.status} />
          </>
        );
      case "rejected":
        return <p className="text-lg font-semibold">{REJECTED}</p>;
      case "deleted":
        return <p className="text-lg font-semibold">{DELETED}</p>;
      default:
        return <p>{UNKNOWN}</p>;
    }
  }

  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Round</h1>
      {round?.motion?.trim() && <p className="mb-4 break-words text-gray-700">{round.motion}</p>}

      {!loaded && <p>{LOADING}</p>}
      {loadError && <p className="mb-3 text-red-700">{LOAD_ERROR}</p>}

      {round && (
        <>
          <div aria-live="polite">{body(round)}</div>
          {noticeBox()}
          {round.status_at && (
            <p className="mt-6 text-sm text-gray-700">
              {LAST_CHANGE} {karachiDateTime(round.status_at)}
            </p>
          )}
        </>
      )}
    </>
  );
}
