"use client";

// Drills: /drills, for signed-in coaches.
//
// 1. Choose "Make a case" or "Rebut this", with the drills left today
//    (rpc drills_left).
// 2. Spin: the wheel lands on a random motion and a random side. Rebut this
//    also shows the other side's argument. One "Spin again".
// 3. Prepare: a 5-minute countdown, "I'm ready", and notes that aren't saved.
// 4. Speak: the microphone was asked for at Spin, so after a 3-2-1 at zero it
//    records by itself, up to 5 minutes, with a moving level.
// 5. Send: add the drills row, upload the recording straight to Storage
//    ({user id}/drills/{drill id}), call /api/drill, then read the row every
//    3 seconds until it is done or failed.
// 6. Feedback, then "Spin another". Past drills sit below, newest first.
//
// Nothing here writes a table but the new drills row. Leaving halfway loses
// nothing already sent: the drill stays in the list and opens from there.

import { useCallback, useEffect, useRef, useState } from "react";
import type { Side } from "@/lib/positions";
import { karachiDateTime } from "@/lib/time";
import { MAX_INPUT_BYTES, MAX_UPLOAD_BYTES, isAudio, isVideo, needsShrinking, shrink } from "@/lib/shrink";
import Loading from "@/components/ui/Loading";
import Warning from "@/components/ui/Warning";
import Wheel from "./Wheel";
import Feedback from "./Feedback";
import {
  KIND_LABEL,
  SIDE_LABEL,
  SIDE_LONG,
  addDrill,
  isDone,
  isFailed,
  isNotSent,
  limitMessage,
  loadDrill,
  loadDrills,
  loadDrillsLeft,
  loadMotions,
  startDrill,
  uploadRecording,
  type Drill,
  type Kind,
  type Left,
  type Motion,
} from "./data";
import { LevelMeter, askForMic, isIphone, pickMimeType, stopStream, type MicState } from "./recorder";
import "./drills.css";

const PREP_SECONDS = 5 * 60;
const SPEAK_SECONDS = 5 * 60;
const POLL_MS = 3000;
// A speech shorter than this is probably a slip of the thumb: ask first.
const SHORT_SPEECH_SECONDS = 15;
// The first stretch of waiting is the listening.
const LISTENING_MS = 25_000;
// After this long with no answer, offer to send it again.
const STALE_MS = 3 * 60_000;
// Getting ready again after "Record again" or "Use the microphone".
const RESTART_SECONDS = 10;

// TODO: wording. None of these are in WORDING.md yet; they are new lines in
// the same voice.
const INTRO = "Five minutes to prepare, up to five to speak, then feedback on your speech.";
const CHOOSE = "Choose a drill";
const CHOOSE_FIRST = "Choose Make a case or Rebut this first.";
const CASE_HOW = "Build a speech for your side.";
const REBUT_HOW = "Answer the other side's argument.";
const SPIN = "Spin";
const SPIN_AGAIN = "Spin again";
const SPINNING = "Spinning…";
const START_PREP = "Start my 5 minutes";
const READY = "I'm ready";
const STOP = "Stop and send";
const SPIN_ANOTHER = "Spin another";
const NOTES_LABEL = "Your notes";
const NOTES_HINT = "Only on this screen. We don't save them.";
const MOTIONS_ERROR = "We couldn't load the motions. Check your internet and try again.";
const NO_MOTIONS = "No motions to spin yet. Check back soon.";
const NO_REBUT_MOTIONS = "No motions with an argument to rebut yet. Try Make a case.";
const LEFT_ERROR = "We couldn't check how many drills you have left today.";
const DRILLS_ERROR = "We couldn't load your past drills. Check your internet and try again.";
const PAST_EMPTY = "No drills yet. Spin the wheel above to start your first one.";
const LISTENING = "Listening to your speech…";
const WRITING = "Writing your feedback…";
const WAIT_NOTE = "This takes a minute or two. You can leave this page: the drill waits for you below.";
const STALE_NOTE = "This is taking longer than usual.";
const SEND_AGAIN = "Send it again";
const NOT_SENT_NOTE = "This drill was saved but never sent for feedback.";
const TRY_AGAIN = "Try again";
const FAILED_TITLE = "This drill didn't work.";
const FAILED_PLAIN = "Something went wrong while we listened. Your drill wasn't counted twice. Try again.";
const SAVE_FAILED = "We couldn't save the drill. Check your internet and try again. Your recording is still here.";
const UPLOAD_FAILED = "The recording didn't upload. Check your internet and try again. Your recording is still here.";
const SIGNED_OUT = "You're signed out. Sign in, then come back to Drills.";

type Stage = "start" | "prep" | "count" | "speak" | "short" | "upload" | "send" | "result";
type SendStep = "save" | "upload" | "start";

type Load<T> = { state: "loading" } | { state: "error" } | { state: "ok"; value: T };

function mmss(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function minutesWords(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m === 0) return `${r} seconds`;
  if (r === 0) return m === 1 ? "1 minute" : `${m} minutes`;
  return `${m} minute${m === 1 ? "" : "s"} ${r} seconds`;
}

function other(side: Side): Side {
  return side === "prop" ? "opp" : "prop";
}

type WakeLockSentinelLike = { release: () => Promise<void> };

export default function DrillsView() {
  // ---------- What we read ----------
  const [left, setLeft] = useState<Load<Left | null>>({ state: "loading" });
  const [motions, setMotions] = useState<Load<Motion[]>>({ state: "loading" });
  const [past, setPast] = useState<Load<Drill[]>>({ state: "loading" });

  // ---------- The drill in hand ----------
  const [stage, setStage] = useState<Stage>("start");
  const [kind, setKind] = useState<Kind | null>(null);
  const [chooseHint, setChooseHint] = useState(false);
  const [motion, setMotion] = useState<Motion | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [spinKey, setSpinKey] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState(false);
  const [spinsLeft, setSpinsLeft] = useState(1);
  const [notes, setNotes] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [prepEndsAt, setPrepEndsAt] = useState(0);
  const [prepStartedAt, setPrepStartedAt] = useState(0);
  const [prepSeconds, setPrepSeconds] = useState(0);
  const [count, setCount] = useState(3);
  const [speakStartedAt, setSpeakStartedAt] = useState(0);
  const [recording, setRecording] = useState<Blob | null>(null);
  const [recordedSeconds, setRecordedSeconds] = useState(0);

  // ---------- The microphone ----------
  const [mic, setMic] = useState<MicState>("idle");
  const streamRef = useRef<MediaStream | null>(null);
  const meterRef = useRef<LevelMeter | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const levelBarRef = useRef<HTMLDivElement | null>(null);
  const wakeRef = useRef<WakeLockSentinelLike | null>(null);

  // ---------- Upload instead ----------
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [shrinkPct, setShrinkPct] = useState<number | null>(null);

  // ---------- Sending and the result ----------
  const [sendStep, setSendStep] = useState<SendStep>("save");
  const [sendError, setSendError] = useState<{ message: string; retry: boolean } | null>(null);
  const [drillId, setDrillId] = useState<string | null>(null);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [waitStartedAt, setWaitStartedAt] = useState(0);
  const [lastChangeAt, setLastChangeAt] = useState(0);
  const [retryMsg, setRetryMsg] = useState("");
  const [retrying, setRetrying] = useState(false);
  const [readError, setReadError] = useState(false);

  const topRef = useRef<HTMLDivElement | null>(null);

  // ---------- Loading ----------

  const refreshLeft = useCallback(() => {
    loadDrillsLeft().then((v) => setLeft(v ? { state: "ok", value: v } : { state: "error" }));
  }, []);

  const refreshPast = useCallback(() => {
    loadDrills().then((v) => setPast(v ? { state: "ok", value: v } : { state: "error" }));
  }, []);

  const refreshMotions = useCallback(() => {
    loadMotions().then((v) => setMotions(v ? { state: "ok", value: v } : { state: "error" }));
  }, []);

  useEffect(() => {
    refreshLeft();
    refreshPast();
    refreshMotions();
  }, [refreshLeft, refreshPast, refreshMotions]);

  const limit = left.state === "ok" && left.value ? left.value.limit : null;
  const used = left.state === "ok" && left.value ? left.value.used : null;
  const remaining = limit !== null && used !== null ? Math.max(0, limit - used) : null;
  const outOfDrills = remaining === 0;

  // ---------- Cleaning up ----------

  const releaseWake = useCallback(() => {
    const w = wakeRef.current;
    wakeRef.current = null;
    w?.release().catch(() => {});
  }, []);

  const keepAwake = useCallback(() => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (t: "screen") => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || wakeRef.current) return;
    nav.wakeLock
      .request("screen")
      .then((w) => {
        wakeRef.current = w;
      })
      .catch(() => {});
  }, []);

  const closeMic = useCallback(() => {
    try {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
    } catch {
      // already stopped
    }
    recorderRef.current = null;
    stopStream(streamRef.current);
    streamRef.current = null;
    meterRef.current?.close();
    meterRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      closeMic();
      releaseWake();
    };
  }, [closeMic, releaseWake]);

  // Warn before leaving while something would be lost: a speech being
  // recorded, or one that hasn't finished going up.
  useEffect(() => {
    const risky =
      stage === "speak" ||
      stage === "count" ||
      stage === "short" ||
      (stage === "send" && (sendStep !== "start" || !!sendError));
    if (!risky) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [stage, sendStep, sendError]);

  // ---------- The clock ----------

  const ticking = stage === "prep" || stage === "count" || stage === "speak" || stage === "result";
  useEffect(() => {
    if (!ticking) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [ticking]);

  // ---------- Microphone ----------

  const requestMic = useCallback(() => {
    if (streamRef.current) {
      setMic("ok");
      return;
    }
    // Made inside the tap, so Safari lets the level meter run.
    if (!meterRef.current) meterRef.current = new LevelMeter();
    meterRef.current.prime();
    setMic("asking");
    askForMic().then(({ state, stream }) => {
      if (stream) {
        streamRef.current = stream;
        meterRef.current?.attach(stream);
      }
      setMic(state);
    });
  }, []);

  // ---------- Spin ----------

  const pickRandom = useCallback(
    (forKind: Kind, avoid: string | null): { m: Motion; s: Side } | null => {
      if (motions.state !== "ok") return null;
      const s: Side = Math.random() < 0.5 ? "prop" : "opp";
      const pool = motions.value.filter((m) => {
        if (forKind === "rebuttal" && !m.argument[other(s)]) return false;
        return true;
      });
      if (pool.length === 0) return null;
      const fresh = pool.length > 1 ? pool.filter((m) => m.id !== avoid) : pool;
      return { m: fresh[Math.floor(Math.random() * fresh.length)], s };
    },
    [motions],
  );

  const [spinError, setSpinError] = useState("");

  const spin = (again: boolean) => {
    if (!kind) {
      setChooseHint(true);
      return;
    }
    if (outOfDrills) return;
    const choice = pickRandom(kind, motion?.id ?? null);
    if (!choice) {
      setSpinError(kind === "rebuttal" ? NO_REBUT_MOTIONS : NO_MOTIONS);
      return;
    }
    setSpinError("");
    // Ask now, not at the end of the timer, so recording can start by itself.
    if (mic === "idle" || mic === "blocked") requestMic();
    if (again) setSpinsLeft((n) => n - 1);
    setMotion(choice.m);
    setSide(choice.s);
    setLanded(false);
    setSpinning(true);
    setSpinKey((k) => k + 1);
  };

  const onLanded = useCallback(() => {
    setSpinning(false);
    setLanded(true);
  }, []);

  // ---------- Prepare ----------

  const startPrep = () => {
    const t = Date.now();
    setPrepStartedAt(t);
    setPrepEndsAt(t + PREP_SECONDS * 1000);
    setNow(t);
    setStage("prep");
    keepAwake();
    topRef.current?.scrollIntoView({ block: "start" });
  };

  const beginSpeaking = useCallback(() => {
    // Still waiting for the phone's "Allow microphone?": wait for the answer.
    if (mic === "asking") return;
    const t = Date.now();
    setPrepSeconds(Math.min(PREP_SECONDS, Math.round((t - prepStartedAt) / 1000)));
    if (mic === "ok" && streamRef.current) {
      setCount(3);
      setNow(t);
      setStage("count");
    } else {
      setStage("upload");
      releaseWake();
    }
  }, [mic, prepStartedAt, releaseWake]);

  // Zero: on to speaking.
  useEffect(() => {
    if (stage === "prep" && prepEndsAt && now >= prepEndsAt) {
      const id = setTimeout(beginSpeaking, 0);
      return () => clearTimeout(id);
    }
  }, [stage, now, prepEndsAt, beginSpeaking]);

  // ---------- Speak ----------

  const finishRecording = useCallback(() => {
    const rec = recorderRef.current;
    if (!rec || rec.state === "inactive") return;
    rec.stop();
  }, []);

  const startRecording = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) {
      setStage("upload");
      return;
    }
    const mimeType = pickMimeType();
    let rec: MediaRecorder;
    try {
      rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      setMic("none");
      setStage("upload");
      return;
    }
    chunksRef.current = [];
    const started = Date.now();
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onstop = () => {
      const type = (rec.mimeType || mimeType || (isIphone() ? "audio/mp4" : "audio/webm")).split(";")[0];
      const blob = new Blob(chunksRef.current, { type });
      const seconds = Math.min(SPEAK_SECONDS, (Date.now() - started) / 1000);
      recorderRef.current = null;
      // The microphone goes off as soon as the speech ends.
      stopStream(streamRef.current);
      streamRef.current = null;
      meterRef.current?.close();
      meterRef.current = null;
      setMic("idle");
      releaseWake();
      setRecording(blob);
      setRecordedSeconds(seconds);
      if (seconds < SHORT_SPEECH_SECONDS) setStage("short");
      else setStage("send");
    };
    recorderRef.current = rec;
    rec.start(1000);
    setSpeakStartedAt(started);
    setNow(started);
    setStage("speak");
  }, [releaseWake]);

  // 3, 2, 1, then record.
  useEffect(() => {
    if (stage !== "count") return;
    if (count <= 0) {
      const id = setTimeout(startRecording, 0);
      return () => clearTimeout(id);
    }
    const id = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [stage, count, startRecording]);

  // Five minutes: stop by itself.
  useEffect(() => {
    if (stage === "speak" && speakStartedAt && now - speakStartedAt >= SPEAK_SECONDS * 1000) {
      finishRecording();
    }
  }, [stage, now, speakStartedAt, finishRecording]);

  // The moving level. Paused by the browser when the tab is hidden.
  useEffect(() => {
    if (stage !== "speak" && stage !== "prep") return;
    let raf = 0;
    let shown = 0;
    const draw = () => {
      const target = meterRef.current?.level() ?? 0;
      shown = target > shown ? target : shown * 0.85 + target * 0.15;
      const bar = levelBarRef.current;
      if (bar) bar.style.transform = `scaleX(${Math.max(0.02, shown)})`;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [stage, mic]);

  // Back to the microphone after an upload or a very short speech: a short
  // countdown to get ready, and the preparation time already used is kept.
  const restartWithMic = () => {
    requestMic();
    const t = Date.now();
    setPrepStartedAt(t - prepSeconds * 1000);
    setPrepEndsAt(t + RESTART_SECONDS * 1000);
    setNow(t);
    keepAwake();
    setStage("prep");
  };

  // ---------- Upload instead ----------

  const switchToUpload = () => {
    if (stage === "prep") {
      setPrepSeconds(Math.min(PREP_SECONDS, Math.round((Date.now() - prepStartedAt) / 1000)));
    }
    closeMic();
    releaseWake();
    setMic((m) => (m === "ok" ? "idle" : m));
    setStage("upload");
  };

  const chooseFile = async (file: File | null) => {
    setUploadError("");
    setUploadFile(null);
    if (!file) return;
    if (!isAudio(file) && !isVideo(file)) {
      setUploadError(`${file.name} isn't an audio or video file. Choose the recording of your speech.`);
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setUploadError("This file is over 1 GB. Choose just your speech, up to 5 minutes.");
      return;
    }
    if (!needsShrinking(file)) {
      setUploadFile(file);
      return;
    }
    setShrinkPct(0);
    const result = await shrink(file, setShrinkPct);
    setShrinkPct(null);
    if (result.ok) setUploadFile(result.file);
    else if (result.reason === "too_long")
      setUploadError("This recording is too long. Choose just your speech, up to 5 minutes.");
    else
      setUploadError(
        "This device couldn't shrink the file. Save it as a small MP3 first, then choose it again.",
      );
  };

  const sendUpload = () => {
    if (!uploadFile) {
      setUploadError("Choose a recording of your speech first.");
      return;
    }
    if (uploadFile.size >= MAX_UPLOAD_BYTES) {
      setUploadError("This recording is over 50 MB. Choose just your speech, up to 5 minutes.");
      return;
    }
    setRecording(uploadFile);
    setStage("send");
  };

  // ---------- Send ----------

  const openResult = useCallback((d: Drill, fresh: boolean) => {
    setDrillId(d.id);
    setDrill(d);
    const t = Date.now();
    setWaitStartedAt(fresh ? t : 0);
    setLastChangeAt(t);
    setNow(t);
    setRetryMsg("");
    setReadError(false);
    setStage("result");
  }, []);

  const runSend = useCallback(
    async (existingId: string | null) => {
      if (!recording || !motion || !side || !kind) return;
      setSendError(null);
      let id = existingId;
      if (!id) {
        setSendStep("save");
        // Check the day's limit first, so no drill is saved that can't be sent.
        const today = await loadDrillsLeft();
        if (today) setLeft({ state: "ok", value: today });
        if (today && today.used >= today.limit) {
          setSendError({ message: limitMessage(today.limit), retry: false });
          return;
        }
        id = await addDrill({
          kind,
          motionId: motion.id,
          motion: motion.motion,
          side,
          argument: kind === "rebuttal" ? motion.argument[other(side)] || null : null,
          prepSeconds,
        });
        if (!id) {
          setSendError({ message: SAVE_FAILED, retry: true });
          return;
        }
        setDrillId(id);
      }
      setSendStep("upload");
      const up = await uploadRecording(id, recording);
      if (up === "signed_out") {
        setSendError({ message: SIGNED_OUT, retry: false });
        return;
      }
      if (up === "failed") {
        setSendError({ message: UPLOAD_FAILED, retry: true });
        return;
      }
      setSendStep("start");
      const res = await startDrill(id, limit);
      refreshLeft();
      refreshPast();
      if (!res.ok) {
        setSendError({ message: res.message, retry: res.kind === "retry" });
        return;
      }
      const fresh = (await loadDrill(id)) ?? {
        id,
        kind,
        motion: motion.motion,
        side,
        argument: "",
        status: "",
        reason: "",
        createdAt: new Date().toISOString(),
        feedback: null,
        transcript: "",
      };
      openResult(fresh, true);
    },
    [recording, motion, side, kind, prepSeconds, limit, refreshLeft, refreshPast, openResult],
  );

  // Start sending as soon as the stage turns to send.
  const sentFor = useRef<Blob | null>(null);
  useEffect(() => {
    if (stage !== "send" || !recording || sentFor.current === recording) return;
    sentFor.current = recording;
    const id = setTimeout(() => void runSend(drillId), 0);
    return () => clearTimeout(id);
  }, [stage, recording, drillId, runSend]);

  // ---------- Waiting: read the row every 3 seconds ----------

  const settled = !!drill && (isDone(drill) || isFailed(drill));
  useEffect(() => {
    if (stage !== "result" || !drillId || settled) return;
    let alive = true;
    const id = setInterval(() => {
      loadDrill(drillId).then((d) => {
        if (!alive) return;
        if (!d) {
          setReadError(true);
          return;
        }
        setReadError(false);
        setDrill((prev) => {
          if (!prev || prev.status !== d.status) setLastChangeAt(Date.now());
          return d;
        });
        if (isDone(d) || isFailed(d)) refreshPast();
      });
    }, POLL_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [stage, drillId, settled, refreshPast]);

  // The headline takes focus when the feedback arrives.
  const doneNow = !!drill && isDone(drill);
  useEffect(() => {
    if (stage === "result" && doneNow) {
      const id = setTimeout(() => {
        const h = document.getElementById("drill-headline");
        h?.focus({ preventScroll: true });
      }, 0);
      return () => clearTimeout(id);
    }
  }, [stage, doneNow, drillId]);

  const tryAgain = async () => {
    if (!drillId) return;
    setRetrying(true);
    setRetryMsg("");
    const res = await startDrill(drillId, limit);
    setRetrying(false);
    if (!res.ok) {
      setRetryMsg(res.message);
      return;
    }
    const d = await loadDrill(drillId);
    if (d) openResult(d, true);
    else {
      setDrill((prev) => (prev ? { ...prev, status: "", reason: "" } : prev));
      setWaitStartedAt(Date.now());
    }
    refreshPast();
  };

  // ---------- Start over ----------

  const reset = () => {
    closeMic();
    releaseWake();
    setMic("idle");
    setStage("start");
    setMotion(null);
    setSide(null);
    setLanded(false);
    setSpinning(false);
    setSpinsLeft(1);
    setNotes("");
    setRecording(null);
    setRecordedSeconds(0);
    setUploadFile(null);
    setUploadError("");
    setSendError(null);
    setDrillId(null);
    setDrill(null);
    setPrepEndsAt(0);
    setPrepSeconds(0);
    sentFor.current = null;
    refreshLeft();
    topRef.current?.scrollIntoView({ block: "start" });
  };

  const openPast = (d: Drill) => {
    if (stage === "prep" || stage === "count" || stage === "speak") return;
    closeMic();
    releaseWake();
    setMic("idle");
    setMotion(null);
    setSide(null);
    setKind(d.kind);
    setRecording(null);
    sentFor.current = null;
    openResult(d, false);
    topRef.current?.scrollIntoView({ block: "start" });
  };

  // ---------- Pieces ----------

  const busyRecording = stage === "prep" || stage === "count" || stage === "speak";

  const leftLine = (() => {
    if (left.state === "loading") return null;
    if (left.state === "error" || remaining === null) {
      return <p className="hint">{LEFT_ERROR}</p>;
    }
    return (
      <p className="drill-left">
        <span className="drill-left-num">{remaining}</span> of {limit} drills left today
      </p>
    );
  })();

  const motionCard = motion && side && (
    <div className="drill-picked">
      <p className="drill-you">
        You are{" "}
        <span className={`side-${side} drill-side`}>
          {SIDE_LONG[side]} ({SIDE_LABEL[side]})
        </span>
      </p>
      <div className="card card-flat drill-motion-card">
        <p className="drill-label">The motion</p>
        <p className="drill-motion">{motion.motion}</p>
      </div>
      {kind === "rebuttal" && motion.argument[other(side)] && (
        <div className={`paper drill-arg side-${other(side)}`}>
          <p className="drill-label">
            <span className={`side-${other(side)}`}>{SIDE_LABEL[other(side)]}</span>&apos;s
            argument. Rebut this:
          </p>
          <p>{motion.argument[other(side)]}</p>
        </div>
      )}
    </div>
  );

  const micBlockedHelp = (
    <Warning title="We can't hear you: the microphone is blocked." role="alert">
      <p className="mt-2">To allow it:</p>
      <ul className="drill-how">
        <li>
          <span className="font-bold">iPhone (Safari):</span> tap <q>aA</q> at the left of the
          address bar, then Website Settings. Set Microphone to Allow. If it still doesn&apos;t
          ask, open the Settings app, then Safari, then Microphone, and choose Allow.
        </li>
        <li>
          <span className="font-bold">Android (Chrome):</span> tap the icon at the left of the
          address bar, then Permissions. Turn Microphone on.
        </li>
      </ul>
      <p className="mt-2">Then tap Try the microphone again.</p>
      <div className="drill-actions">
        <button type="button" className="btn btn-wrap" onClick={requestMic}>
          Try the microphone again
        </button>
        <button type="button" className="btn btn-wrap" onClick={switchToUpload}>
          Upload a recording instead
        </button>
      </div>
    </Warning>
  );

  const micNoneHelp = (
    <Warning title="This browser can't record here.">
      <p>Record your speech on your phone&apos;s voice recorder, then upload it.</p>
      <div className="drill-actions">
        <button type="button" className="btn btn-wrap" onClick={switchToUpload}>
          Upload a recording instead
        </button>
      </div>
    </Warning>
  );

  // ---------- Stages ----------

  let main: React.ReactNode;

  if (stage === "start") {
    const loadingMotions = motions.state === "loading";
    main = (
      <>
        <fieldset className="drill-kinds" disabled={spinning || landed}>
          <legend className="label">{CHOOSE}</legend>
          <div className="drill-kind-row">
            {(["case", "rebuttal"] as Kind[]).map((k) => (
              <label key={k} className="choice drill-kind">
                <input
                  type="radio"
                  name="kind"
                  value={k}
                  checked={kind === k}
                  onChange={() => {
                    setKind(k);
                    setChooseHint(false);
                    setSpinError("");
                  }}
                />
                <span>
                  <span className="drill-kind-name">{KIND_LABEL[k]}</span>
                  <span className="drill-kind-how">{k === "case" ? CASE_HOW : REBUT_HOW}</span>
                </span>
              </label>
            ))}
          </div>
          {chooseHint && !kind && (
            <Warning boxed={false} role="alert" className="mt-2">
              {CHOOSE_FIRST}
            </Warning>
          )}
        </fieldset>

        {leftLine}

        {outOfDrills ? (
          <Warning title={limitMessage(limit)} role="status" />
        ) : motions.state === "error" ? (
          <Warning title={MOTIONS_ERROR} role="alert">
            <div className="drill-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setMotions({ state: "loading" });
                  refreshMotions();
                }}
              >
                {TRY_AGAIN}
              </button>
            </div>
          </Warning>
        ) : motions.state === "ok" && motions.value.length === 0 ? (
          <div className="empty">
            <p>{NO_MOTIONS}</p>
          </div>
        ) : (
          <div className="drill-spin">
            <Wheel spinKey={spinKey} side={side} onLanded={onLanded} />
            <p className="sr-only" aria-live="polite">
              {spinning
                ? SPINNING
                : landed && motion && side
                  ? `Landed on ${SIDE_LONG[side]}. The motion: ${motion.motion}`
                  : ""}
            </p>
            {spinError && <Warning role="alert">{spinError}</Warning>}
            {landed && motionCard}
            {mic === "blocked" && landed && micBlockedHelp}
            {mic === "none" && landed && micNoneHelp}
            <div className="drill-actions">
              {!landed ? (
                <button
                  type="button"
                  className="btn btn-primary drill-big"
                  onClick={() => spin(false)}
                  disabled={spinning || loadingMotions}
                >
                  {spinning ? SPINNING : loadingMotions ? "Loading motions…" : SPIN}
                </button>
              ) : (
                <>
                  <button type="button" className="btn btn-primary drill-big" onClick={startPrep}>
                    {START_PREP}
                  </button>
                  {spinsLeft > 0 && (
                    <button type="button" className="btn drill-big" onClick={() => spin(true)}>
                      {SPIN_AGAIN}
                    </button>
                  )}
                </>
              )}
            </div>
            {landed && spinsLeft > 0 && (
              <p className="hint">You can spin again once.</p>
            )}
          </div>
        )}
      </>
    );
  } else if (stage === "prep") {
    const secondsLeft = (prepEndsAt - now) / 1000;
    main = (
      <>
        {motionCard}
        <div className="drill-clock" role="timer" aria-label={`Preparation: ${minutesWords(secondsLeft)} left`}>
          <p className="drill-label">Prepare</p>
          <p className="drill-time" aria-hidden="true">
            {mmss(secondsLeft)}
          </p>
        </div>
        {mic === "ok" && (
          <div className="drill-micline">
            <p className="hint">Microphone on. Recording starts by itself at zero, after 3, 2, 1.</p>
            <div className="drill-level" aria-hidden="true">
              <div className="drill-level-fill" ref={levelBarRef} />
            </div>
          </div>
        )}
        {mic === "asking" && <p className="hint">Allow the microphone when your phone asks.</p>}
        {mic === "blocked" && micBlockedHelp}
        {mic === "none" && micNoneHelp}
        <div className="drill-actions">
          <button type="button" className="btn btn-primary drill-big" onClick={beginSpeaking}>
            {READY}
          </button>
        </div>
        <label className="label mt-6" htmlFor="drill-notes">
          {NOTES_LABEL}
        </label>
        <p className="hint" id="drill-notes-hint">
          {NOTES_HINT}
        </p>
        <textarea
          id="drill-notes"
          className="field drill-notes"
          rows={6}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-describedby="drill-notes-hint"
        />
      </>
    );
  } else if (stage === "count") {
    main = (
      <>
        {motionCard}
        <div className="drill-clock">
          <p className="drill-label">Recording starts in</p>
          <p className="drill-time drill-count" aria-live="assertive">
            {Math.max(1, count)}
          </p>
        </div>
      </>
    );
  } else if (stage === "speak") {
    const spoken = (now - speakStartedAt) / 1000;
    main = (
      <>
        {motionCard}
        <div className="drill-clock" role="timer" aria-label={`Speaking: ${minutesWords(SPEAK_SECONDS - spoken)} left`}>
          <p className="drill-label">
            <span className="drill-dot" aria-hidden="true" /> Recording
          </p>
          <p className="drill-time" aria-hidden="true">
            {mmss(SPEAK_SECONDS - spoken)}
          </p>
          <p className="hint">It stops by itself at 5 minutes.</p>
        </div>
        <div className="drill-micline">
          <p className="hint">If this bar moves when you talk, we can hear you.</p>
          <div className="drill-level" aria-hidden="true">
            <div className="drill-level-fill" ref={levelBarRef} />
          </div>
        </div>
        <div className="drill-actions">
          <button type="button" className="btn btn-primary drill-big" onClick={finishRecording}>
            {STOP}
          </button>
        </div>
        {notes && (
          <div className="drill-notes-read">
            <p className="drill-label">Your notes</p>
            <p className="drill-notes-text">{notes}</p>
          </div>
        )}
      </>
    );
  } else if (stage === "short") {
    main = (
      <>
        <Warning title={`That was only ${minutesWords(recordedSeconds)}.`} role="alert">
          <p>Sending it uses one of today&apos;s drills.</p>
        </Warning>
        <div className="drill-actions">
          <button type="button" className="btn btn-primary drill-big" onClick={() => setStage("send")}>
            Send it anyway
          </button>
          <button
            type="button"
            className="btn drill-big"
            onClick={() => {
              setRecording(null);
              setCount(3);
              restartWithMic();
            }}
          >
            Record again
          </button>
        </div>
      </>
    );
  } else if (stage === "upload") {
    main = (
      <>
        {motionCard}
        <h2 className="item-title mt-6">Upload a recording instead</h2>
        <p className="hint">
          Record your speech with your phone&apos;s voice recorder, up to 5 minutes, then choose it
          here. Audio or video.
        </p>
        <label className="label mt-4" htmlFor="drill-file">
          Your recording
        </label>
        <input
          id="drill-file"
          type="file"
          className="file"
          accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.opus,.webm,.mp4,.mov"
          disabled={shrinkPct !== null}
          aria-invalid={uploadError ? true : undefined}
          aria-describedby={uploadError ? "drill-file-error" : undefined}
          onChange={(e) => void chooseFile(e.target.files?.[0] ?? null)}
        />
        {shrinkPct !== null && (
          <p className="hint" role="status">
            Shrinking it on your device: {shrinkPct}%. Nothing has been uploaded yet.
          </p>
        )}
        {uploadError && (
          <Warning boxed={false} role="alert" className="mt-2">
            <span id="drill-file-error">{uploadError}</span>
          </Warning>
        )}
        <div className="drill-actions">
          <button
            type="button"
            className="btn btn-primary drill-big"
            onClick={sendUpload}
            disabled={shrinkPct !== null}
          >
            Send for feedback
          </button>
          {mic !== "none" && (
            <button
              type="button"
              className="btn drill-big"
              onClick={() => {
                restartWithMic();
              }}
            >
              Use the microphone
            </button>
          )}
        </div>
      </>
    );
  } else if (stage === "send") {
    const steps: { key: SendStep; label: string }[] = [
      { key: "save", label: "Saving your drill" },
      { key: "upload", label: "Uploading your recording" },
      { key: "start", label: "Sending it for feedback" },
    ];
    const at = steps.findIndex((s) => s.key === sendStep);
    main = (
      <>
        {motionCard}
        <ol className="drill-steps" aria-live="polite">
          {steps.map((s, i) => (
            <li key={s.key} className={i < at ? "is-done" : i === at ? "is-now" : ""}>
              {s.label}
              {i < at ? ": done" : i === at && !sendError ? "…" : ""}
            </li>
          ))}
        </ol>
        {sendError && (
          <Warning title={sendError.message} role="alert">
            {sendError.retry && (
              <div className="drill-actions">
                <button type="button" className="btn btn-primary" onClick={() => void runSend(drillId)}>
                  {TRY_AGAIN}
                </button>
              </div>
            )}
            {!sendError.retry && (
              <div className="drill-actions">
                <button type="button" className="btn" onClick={reset}>
                  {SPIN_ANOTHER}
                </button>
              </div>
            )}
          </Warning>
        )}
      </>
    );
  } else {
    // result
    const d = drill;
    if (!d) {
      main = <Loading />;
    } else if (isDone(d)) {
      main = (
        <>
          <Feedback drill={d} />
          <div className="drill-actions">
            <button
              type="button"
              className="btn btn-primary drill-big"
              onClick={reset}
              disabled={outOfDrills}
            >
              {SPIN_ANOTHER}
            </button>
          </div>
          {outOfDrills && <p className="hint">{limitMessage(limit)}</p>}
        </>
      );
    } else if (isFailed(d)) {
      main = (
        <>
          <DrillHead d={d} />
          <Warning title={FAILED_TITLE} role="alert">
            <p>{d.reason || FAILED_PLAIN}</p>
            {retryMsg && <p className="mt-2 font-bold">{retryMsg}</p>}
            <div className="drill-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void tryAgain()}
                disabled={retrying}
              >
                {retrying ? "Trying again…" : TRY_AGAIN}
              </button>
              <button type="button" className="btn" onClick={reset}>
                {SPIN_ANOTHER}
              </button>
            </div>
          </Warning>
        </>
      );
    } else {
      const writing =
        /judg|writ|feedback|think|analys/.test(d.status) ||
        (!/transcrib|listen|upload/.test(d.status) &&
          waitStartedAt > 0 &&
          now - waitStartedAt > LISTENING_MS) ||
        (waitStartedAt === 0 && !/transcrib|listen|upload/.test(d.status) && d.status !== "");
      const created = d.createdAt ? new Date(d.createdAt).getTime() : NaN;
      const since = Math.max(lastChangeAt, Number.isFinite(created) ? created : 0);
      const stale = isNotSent(d) ? waitStartedAt === 0 || now - waitStartedAt > STALE_MS : now - since > STALE_MS;
      main = (
        <>
          <DrillHead d={d} />
          {!(isNotSent(d) && waitStartedAt === 0) && (
            <>
              <div className="drill-wait" role="status" aria-live="polite">
                <span className="drill-wait-mark" aria-hidden="true" />
                <p className="drill-wait-words">{writing ? WRITING : LISTENING}</p>
              </div>
              <p className="hint">{WAIT_NOTE}</p>
            </>
          )}
          {readError && (
            <Warning boxed={false} className="mt-2">
              We lost the connection for a moment. Still checking.
            </Warning>
          )}
          {stale && (
            <Warning title={isNotSent(d) ? NOT_SENT_NOTE : STALE_NOTE} className="mt-4">
              {retryMsg && <p className="font-bold">{retryMsg}</p>}
              <div className="drill-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => void tryAgain()}
                  disabled={retrying}
                >
                  {retrying ? "Sending…" : SEND_AGAIN}
                </button>
              </div>
            </Warning>
          )}
          <div className="drill-actions">
            <button type="button" className="btn drill-big" onClick={reset} disabled={outOfDrills}>
              {SPIN_ANOTHER}
            </button>
          </div>
        </>
      );
    }
  }

  return (
    <div className="drills" ref={topRef}>
      <header className="drill-top">
        <h1 className="page-title">Drills</h1>
        <p className="lead">{INTRO}</p>
      </header>

      <section className="drill-stage" aria-label="This drill">
        {main}
      </section>

      <section className="drill-past" aria-labelledby="past-title">
        <h2 id="past-title" className="section-title">
          Past drills
        </h2>
        {past.state === "loading" ? (
          <Loading shape="blocks" count={2} />
        ) : past.state === "error" ? (
          <Warning title={DRILLS_ERROR} role="alert">
            <div className="drill-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setPast({ state: "loading" });
                  refreshPast();
                }}
              >
                {TRY_AGAIN}
              </button>
            </div>
          </Warning>
        ) : past.value.length === 0 ? (
          <div className="empty">
            <p>{PAST_EMPTY}</p>
          </div>
        ) : (
          <ul className="drill-list">
            {past.value.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className="card card-flat drill-item"
                  onClick={() => openPast(d)}
                  disabled={busyRecording}
                  aria-current={stage === "result" && drillId === d.id ? "true" : undefined}
                >
                  <span className="drill-item-top">
                    <span>{KIND_LABEL[d.kind]}</span>
                    {d.side && (
                      <span className={`team side-${d.side}`}>
                        <span className="team-side">{SIDE_LABEL[d.side]}</span>
                      </span>
                    )}
                  </span>
                  <span className="drill-item-motion">{d.motion || "No motion"}</span>
                  <span className="drill-item-foot">
                    <span className="drill-item-status">
                      {isDone(d)
                        ? "Feedback ready"
                        : isFailed(d)
                          ? "Didn't work"
                          : isNotSent(d)
                            ? "Not sent"
                            : "Still working"}
                    </span>
                    {d.createdAt && <span className="hint">{karachiDateTime(d.createdAt)}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {busyRecording && past.state === "ok" && past.value.length > 0 && (
          <p className="hint mt-2">Finish this drill to open a past one.</p>
        )}
      </section>
    </div>
  );
}

function DrillHead({ d }: { d: Drill }) {
  return (
    <div className="drill-picked">
      <p className="drill-meta">
        {KIND_LABEL[d.kind]}
        {d.side && (
          <>
            {" · "}
            <span className={`side-${d.side} font-bold`}>{SIDE_LABEL[d.side]}</span>
          </>
        )}
        {d.createdAt && <> · {karachiDateTime(d.createdAt)}</>}
      </p>
      {d.motion && <p className="drill-motion-small">{d.motion}</p>}
    </div>
  );
}
