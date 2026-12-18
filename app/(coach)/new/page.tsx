"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { POSITIONS, codeFor, sideOf, speechName } from "@/lib/positions";
import { sendStart } from "@/lib/start";
import {
  MAX_INPUT_BYTES,
  MB,
  isAudio,
  isVideo,
  needsShrinking,
  shrink,
} from "@/lib/shrink";
import PlanLimitBox from "@/components/PlanLimitBox";
import SpeechTag from "@/components/ui/SpeechTag";
import Stage from "@/components/ui/Stage";
import Warning from "@/components/ui/Warning";
import { uploadWithProgress } from "./uploadWithProgress";
import "./new.css";

// Our short debate (public bucket test-debate, file full-debate.mp3).
// The speaker names are made up by Qazi's choice; they are not real people.
const SHORT_DEBATE = {
  file: "full-debate.mp3",
  motion:
    "This House Supports restrictions on free speech to combat the rise of right-wing populism.",
  infoSlide: "",
  propTeam: "England",
  oppTeam: "Singapore",
  // In speaking order: P1, O1, P2, O2, P3, O3, OR, PR.
  // Replies are given by each team's first speaker.
  names: ["Oliver", "Wei Ling", "Charlotte", "Arjun", "Harry", "Hafiz", "Wei Ling", "Oliver"],
};

// Umair's wording from WORDING.md ("New round page") where it has a line.
// Strings marked TODO: wording are not in WORDING.md and are still placeholders.

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = "audio/*,.mp3,.m4a,.wav,.aac";
const ACCEPT_FULL =
  "audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.opus,.flac,.mp4,.mov,.m4v,.webm,.mkv,.3gp";

type UploadState = "waiting" | "uploading" | "done" | "failed";
type Phase = "form" | "saving" | "uploading" | "starting" | "limit";
type Limit = { used: number | null; limit: number | null; resetsOn: string | null };
type Mode = "one" | "eight";
// The one recording, from the moment it's chosen to ready to upload.
type Prep =
  | { state: "empty" }
  | { state: "fetching" }
  | { state: "shrinking"; name: string; pct: number }
  | { state: "ready"; file: File; from: number | null }
  | { state: "error"; message: string };

const TEST_DEBATE_TITLE = "No recording? Download our test debate.";
const TEST_DEBATE_HOW = "Upload the 8 files here like any round. It counts as one of your rounds.";
const CONSENT = "I have permission to record these speakers.";
const CONSENT_LINK = "How we use the recordings";
const TICK_FIRST = "Tick the permission box to judge this round.";
// Under Judge this debate, once the box is ticked but the form isn't full,
// so the greyed-out button always says why.
const stillNeeded = (items: string[]) => `Still needed to judge this round: ${joinList(items)}.`;

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
// TODO: wording. Not in WORDING.md: the Start judging button after an
// upgrade, the upload states and the save and upload errors.
const START = "Start judging";
const JUDGE = "Judge this debate";
const STARTING = "Starting…";

// TODO: wording. New lines for the one-recording way, in the same voice;
// not in WORDING.md yet.
const DROP_TITLE = "Drop the whole debate here. Audio or video, up to 1 GB.";
const DROP_TAP = "Or tap to choose a file.";
const DROP_AGAIN = "Tap or drop to choose a different file.";
const EIGHT_LINK = "I have 8 separate files";
const ONE_LINK = "I have one recording of the whole debate";
const EIGHT_HOW = "Choose each speech's file next to the speaker's name below.";
const SHORT_TITLE = "No recording? Use our short debate.";
const SHORT_HOW =
  "It goes in the box above, with its motion, teams and names filled in. Nothing to download. It counts as one of your rounds.";
const SHORT_BUTTON = "Use our short debate";
const SHORT_FETCHING = "Getting the short debate…";
const SHORT_FAILED = "We couldn't get the short debate. Check your internet and try again.";
const SHRINKING = "Shrinking it on your device. Nothing has been uploaded yet.";
const SHRINK_FAILED =
  "This device couldn't shrink the file. Try on a laptop, or save it as a small MP3 first.";
const TOO_LONG =
  "This recording is too long. Even shrunk, it's over 50 MB. Trim it to just the debate and try again.";
const OVER_1GB = "This file is over 1 GB. Trim it to just the debate, or save a smaller copy, and try again.";
const notMedia = (name: string) =>
  `${name} isn't an audio or video file. Choose the recording of the debate.`;
const READY_NOTE = "It uploads when you press Judge this debate.";
const UPLOAD_FAILED = "The recording didn't upload. Check your internet and press Upload again.";
const SIGNED_OUT =
  "You're signed out. Sign in, then press Judge this debate again. Your ballot and files are saved.";

// The public test-debate bucket: 1-P1.mp3 to 8-PR.mp3. download: true makes
// phones save the file instead of playing it.
const TEST_FILES = POSITIONS.map(({ position, code, label }) => {
  const name = `${position}-${code}.mp3`;
  const { data } = supabase.storage.from("test-debate").getPublicUrl(name, { download: true });
  return { position, label, name, url: data.publicUrl };
});

function checkFile(file: File, i: number): string {
  if (!file.type.startsWith("audio/")) {
    return `${file.name} isn't an audio file. Choose an audio file for speech ${i + 1} (${codeFor(i + 1)}).`;
  }
  if (file.size >= MAX_BYTES) return "This file is over 50 MB. Save it as MP3 and try again.";
  return "";
}

const UPLOAD_WORDS: Record<UploadState, string> = {
  waiting: "Waiting",
  uploading: "Uploading…",
  done: "Done",
  failed: "Failed",
};

function emptyRow<T>(value: T): T[] {
  return Array.from({ length: 8 }, () => value);
}

function isAlreadyThere(error: unknown): boolean {
  const e = error as { message?: string; statusCode?: string; status?: number; code?: string };
  return (
    e?.statusCode === "409" ||
    e?.status === 409 ||
    e?.code === "ResourceAlreadyExists" ||
    (e?.message ?? "").toLowerCase().includes("already exists")
  );
}

// "18 MB", or "0.4 MB" for a small file.
function sizeOf(bytes: number): string {
  const mb = bytes / MB;
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

function Meter({ pct, label }: { pct: number; label: string }) {
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <div className="meter-fill" style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

function DropIcon() {
  return (
    <svg
      className="drop-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 15V4m0 0L8 8m4-4 4 4" />
      <path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

// Next keeps this page alive in the background after you leave it (React
// Activity), so a sent round's form would still be there when the coach taps
// New round again. Once a round is sent, the form is swapped for a fresh one
// in the same step as the move to the round page.
export default function NewRoundPage() {
  const [form, setForm] = useState(0);
  return <NewRoundForm key={form} onSent={() => setForm((n) => n + 1)} />;
}

function NewRoundForm({ onSent }: { onSent: () => void }) {
  const router = useRouter();

  // The round is sent: go to its page with a fresh form left behind.
  function leaveFor(url: string) {
    startTransition(() => {
      onSent();
      router.push(url);
    });
  }

  // The ballot
  const [motion, setMotion] = useState("");
  const [infoSlide, setInfoSlide] = useState("");
  const [propTeam, setPropTeam] = useState("");
  const [oppTeam, setOppTeam] = useState("");
  const [names, setNames] = useState<string[]>(emptyRow(""));
  const [files, setFiles] = useState<(File | null)[]>(emptyRow<File | null>(null));
  const [fileErrors, setFileErrors] = useState<string[]>(emptyRow(""));
  const [fixes, setFixes] = useState<1 | 2 | 3>(2);
  const [length, setLength] = useState<"short" | "full">("short");
  const [scoresInPdf, setScoresInPdf] = useState(false);
  const [consentAt, setConsentAt] = useState<string | null>(null);

  // The recording: one file of the whole debate (the default) or 8 files.
  const [mode, setMode] = useState<Mode>("one");
  const [prep, setPrep] = useState<Prep>({ state: "empty" });
  const [dragOver, setDragOver] = useState(false);
  const shrinkStop = useRef<AbortController | null>(null);

  // Sending it
  const [phase, setPhase] = useState<Phase>("form");
  const [roundId, setRoundId] = useState<string | null>(null);
  const [speechesSaved, setSpeechesSaved] = useState(false);
  const [uploads, setUploads] = useState<UploadState[]>(emptyRow<UploadState>("waiting"));
  const [fullUpload, setFullUpload] = useState<UploadState>("waiting");
  const [fullPct, setFullPct] = useState(0);
  const [error, setError] = useState("");
  // After a 402: the limit, whether the upgrade went through, and a second start.
  const [limitInfo, setLimitInfo] = useState<Limit | null>(null);
  const [upgraded, setUpgraded] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const limitRef = useRef<HTMLDivElement>(null);

  // On a phone the limit message can land below the screen: bring it up.
  useEffect(() => {
    if (phase === "limit") limitRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [phase]);

  // Leaving the page (or a fresh form) stops any shrinking still running.
  useEffect(() => () => shrinkStop.current?.abort(), []);

  const locked = roundId !== null || phase !== "form";

  const recordingReady =
    mode === "one"
      ? prep.state === "ready"
      : files.every((f, i) => f !== null && fileErrors[i] === "");

  const complete =
    motion.trim() !== "" &&
    propTeam.trim() !== "" &&
    oppTeam.trim() !== "" &&
    names.every((n) => n.trim() !== "") &&
    recordingReady &&
    consentAt !== null;

  // What the coach still has to fill in, in the order of the form.
  const missing: string[] = [];
  if (mode === "one" && !recordingReady) missing.push("the recording");
  if (motion.trim() === "") missing.push("the motion");
  if (propTeam.trim() === "") missing.push("the Prop team name");
  if (oppTeam.trim() === "") missing.push("the Opp team name");
  const namesLeft = names.filter((n) => n.trim() === "").length;
  if (namesLeft > 0) missing.push(namesLeft === 1 ? "1 first name" : `${namesLeft} first names`);
  if (mode === "eight") {
    const filesLeft = files.filter((f, i) => f === null || fileErrors[i] !== "").length;
    if (filesLeft > 0) missing.push(filesLeft === 1 ? "1 speech file" : `${filesLeft} speech files`);
  }

  function setName(i: number, value: string) {
    setNames((prev) => prev.map((n, j) => (j === i ? value : n)));
  }

  function pickFile(i: number, file: File | null) {
    const problem = file ? checkFile(file, i) : "";
    setFiles((prev) => prev.map((f, j) => (j === i ? (problem ? null : file) : f)));
    setFileErrors((prev) => prev.map((e, j) => (j === i ? problem : e)));
  }

  function setUpload(i: number, state: UploadState) {
    setUploads((prev) => prev.map((s, j) => (j === i ? state : s)));
  }

  // The one recording: check it, shrink it if it's a video or over 45 MB,
  // otherwise keep it as it is.
  async function chooseFull(file: File) {
    if (locked) return;
    shrinkStop.current?.abort();
    shrinkStop.current = null;

    if (file.size > MAX_INPUT_BYTES) {
      setPrep({ state: "error", message: OVER_1GB });
      return;
    }
    if (!isAudio(file) && !isVideo(file)) {
      setPrep({ state: "error", message: notMedia(file.name) });
      return;
    }
    if (!needsShrinking(file)) {
      setPrep({ state: "ready", file, from: null });
      return;
    }

    const stop = new AbortController();
    shrinkStop.current = stop;
    setPrep({ state: "shrinking", name: file.name, pct: 0 });
    const result = await shrink(
      file,
      (pct) => {
        if (!stop.signal.aborted) setPrep({ state: "shrinking", name: file.name, pct });
      },
      stop.signal,
    );
    if (stop.signal.aborted) return;
    shrinkStop.current = null;
    if (result.ok) setPrep({ state: "ready", file: result.file, from: file.size });
    else setPrep({ state: "error", message: result.reason === "too_long" ? TOO_LONG : SHRINK_FAILED });
  }

  // Our short debate: fetched from the public bucket straight into the drop
  // area, with its ballot filled in.
  async function loadShortDebate() {
    if (locked) return;
    shrinkStop.current?.abort();
    shrinkStop.current = null;
    setPrep({ state: "fetching" });
    try {
      const { data } = supabase.storage.from("test-debate").getPublicUrl(SHORT_DEBATE.file);
      const res = await fetch(data.publicUrl);
      if (!res.ok) throw new Error(`status ${res.status}`);
      const blob = await res.blob();
      const type = blob.type.startsWith("audio/") ? blob.type : "audio/mpeg";
      const file = new File([blob], SHORT_DEBATE.file, { type });
      setMotion(SHORT_DEBATE.motion);
      setInfoSlide(SHORT_DEBATE.infoSlide);
      setPropTeam(SHORT_DEBATE.propTeam);
      setOppTeam(SHORT_DEBATE.oppTeam);
      setNames([...SHORT_DEBATE.names]);
      await chooseFull(file);
    } catch (err) {
      console.error("Short debate not fetched:", err);
      setPrep({ state: "error", message: SHORT_FAILED });
    }
  }

  function switchMode(next: Mode) {
    if (locked) return;
    shrinkStop.current?.abort();
    shrinkStop.current = null;
    setPrep({ state: "empty" });
    setMode(next);
  }

  async function uploadOne(userId: string, id: string, i: number): Promise<boolean> {
    const file = files[i];
    if (!file) return false;
    setUpload(i, "uploading");
    try {
      const { error } = await supabase.storage
        .from("audio")
        .upload(`${userId}/${id}/${i + 1}`, file, {
          contentType: file.type,
          upsert: false,
        });
      if (error && !isAlreadyThere(error)) {
        console.error(`Upload ${i + 1} failed:`, error.message);
        setUpload(i, "failed");
        return false;
      }
      setUpload(i, "done");
      return true;
    } catch (err) {
      console.error(`Upload ${i + 1} failed:`, err);
      setUpload(i, "failed");
      return false;
    }
  }

  // Runs the whole send. Safe to run again: it skips whatever is already done.
  async function send(current: UploadState[]) {
    setError("");

    const { data: sessionData } = await supabase.auth.getSession();
    const session = sessionData.session;
    if (!session) {
      router.replace("/signin");
      return;
    }

    // a) The round
    let id = roundId;
    if (!id) {
      setPhase("saving");
      const { data, error } = await supabase
        .from("rounds")
        .insert({
          motion: motion.trim(),
          info_slide: infoSlide.trim() === "" ? null : infoSlide.trim(),
          prop_team: propTeam.trim(),
          opp_team: oppTeam.trim(),
          consent_given: true,
          consent_at: consentAt,
          settings: {
            fixes_per_speaker: fixes,
            length,
            scores_in_pdf: scoresInPdf,
          },
          upload_mode: mode,
        })
        .select("id")
        .single();
      if (error || !data) {
        console.error("Round not saved:", error?.message);
        setError("We couldn't save your ballot. Check your internet and press Judge this debate again.");
        setPhase("form");
        return;
      }
      id = data.id as string;
      setRoundId(id);
    }

    // b) The 8 speeches
    if (!speechesSaved) {
      setPhase("saving");
      const { error } = await supabase.from("speeches").insert(
        POSITIONS.map(({ position }, i) => ({
          round_id: id,
          position,
          speaker_name: names[i].trim(),
        })),
      );
      if (error) {
        console.error("Speeches not saved:", error.message);
        setError("We couldn't save the speakers' names. Check your internet and try again.");
        setPhase("form");
        return;
      }
      setSpeechesSaved(true);
    }

    // c) The recording
    setPhase("uploading");
    if (mode === "one") {
      if (fullUpload !== "done") {
        if (prep.state !== "ready") return;
        const file = prep.file;
        setFullUpload("uploading");
        setFullPct(0);
        const result = await uploadWithProgress(
          "audio",
          `${session.user.id}/${id}/full`,
          file,
          file.type || "audio/mpeg",
          setFullPct,
        );
        if (result !== "done") {
          setFullUpload("failed");
          setError(result === "signed_out" ? SIGNED_OUT : UPLOAD_FAILED);
          setPhase("form");
          return;
        }
        setFullUpload("done");
      }
    } else {
      // The 8 files, three at a time, skipping any already done
      const todo = current
        .map((s, i) => (s === "done" ? -1 : i))
        .filter((i) => i >= 0);
      const results = [...current];
      let next = 0;
      async function worker() {
        while (next < todo.length) {
          const i = todo[next++];
          results[i] = (await uploadOne(session!.user.id, id!, i)) ? "done" : "failed";
        }
      }
      await Promise.all([worker(), worker(), worker()]);

      const failed = results
        .map((s, i) => (s === "done" ? null : speechName(i + 1, names[i].trim())))
        .filter((s): s is string => s !== null);
      if (failed.length > 0) {
        setError(`These files didn't upload: ${failed.join(", ")}.`);
        setPhase("form");
        return;
      }
    }

    // d) Start judging
    await startJudging(id);
  }

  // Asks n8n to start this round, which is already saved and uploaded. Used
  // after the uploads, and again by Start judging after an upgrade. Never saves
  // a second round or uploads the files again.
  async function startJudging(id: string) {
    setPhase("starting");
    setError("");
    const r = await sendStart(id, false);
    if (r.ok) {
      leaveFor(`/rounds/${id}`);
      return;
    }
    if (r.kind === "limit") {
      setLimitInfo({ used: r.used, limit: r.limit, resetsOn: r.resetsOn });
      setPhase("limit");
      return;
    }
    // The round page explains the rest and offers Start judging or Try again.
    leaveFor(`/rounds/${id}?start=${r.status}`);
  }

  async function startAgain() {
    if (!roundId || restarting) return;
    setRestarting(true);
    try {
      await startJudging(roundId);
    } finally {
      setRestarting(false);
    }
  }

  const showProgress = roundId !== null || phase !== "form";
  const someFailed = mode === "one" ? fullUpload === "failed" : uploads.some((s) => s === "failed");

  const propSlots = POSITIONS.filter((p) => sideOf(p.position) === "prop");
  const oppSlots = POSITIONS.filter((p) => sideOf(p.position) === "opp");
  const progressFor = (slots: typeof POSITIONS) =>
    slots.map(({ position }) => {
      const i = position - 1;
      return (
        <p key={position} className="flex flex-col items-start gap-1">
          <SpeechTag position={position} name={names[i].trim()} inline />
          <span className="hint">{UPLOAD_WORDS[uploads[i]]}</span>
        </p>
      );
    });

  const busyPrep = prep.state === "fetching" || prep.state === "shrinking";

  return (
    <div className="nr-page mx-auto max-w-3xl">
      <h1 className="page-title">New round</h1>

      {!locked && mode === "eight" && (
        <section className="cork mt-8">
          <h2 className="item-title">{TEST_DEBATE_TITLE}</h2>
          <p className="mt-1">{TEST_DEBATE_HOW}</p>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {TEST_FILES.map((f) => (
              <li key={f.position}>
                <a
                  href={f.url}
                  download={f.name}
                  className={`tag dl-link side-${sideOf(f.position)}`}
                >
                  {f.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (complete && !locked) send(uploads);
        }}
        className="mt-10 flex flex-col gap-6"
      >
        <fieldset disabled={locked} className="flex min-w-0 flex-col gap-6">
          <h2 className="section-title">The recording</h2>
          {mode === "one" ? (
            <div className="flex flex-col gap-4">
              <label
                className={`drop ${dragOver ? "drop-over" : ""} ${locked ? "drop-off" : ""} ${
                  prep.state === "error" ? "drop-bad" : ""
                } ${busyPrep ? "drop-busy" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!locked) setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) chooseFull(file);
                }}
              >
                <DropIcon />
                {prep.state === "ready" ? (
                  <span className="drop-file" key={`${prep.file.name}-${prep.file.size}`}>
                    <span className="drop-title break-all">{prep.file.name}</span>
                    <span className="hint">
                      <span className="pct">{sizeOf(prep.file.size)}</span>
                      {prep.from !== null && (
                        <>
                          , shrunk from <span className="pct">{sizeOf(prep.from)}</span>
                        </>
                      )}
                      . {READY_NOTE}
                    </span>
                    {!locked && <span className="hint">{DROP_AGAIN}</span>}
                  </span>
                ) : (
                  <>
                    <span className="drop-title">{DROP_TITLE}</span>
                    <span className="hint">{DROP_TAP}</span>
                  </>
                )}
                <input
                  type="file"
                  accept={ACCEPT_FULL}
                  className="sr-only"
                  disabled={locked || prep.state === "fetching"}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) chooseFull(file);
                  }}
                />
              </label>

              <div aria-live="polite" className="flex flex-col gap-2">
                {prep.state === "fetching" && <p className="lead">{SHORT_FETCHING}</p>}
                {prep.state === "shrinking" && (
                  <>
                    <p className="lead">
                      {SHRINKING} <span className="pct">{prep.pct}%</span>
                    </p>
                    <Meter pct={prep.pct} label="Shrinking" />
                  </>
                )}
              </div>
              {prep.state === "error" && (
                <Warning role="alert">
                  <p>{prep.message}</p>
                </Warning>
              )}

              <p>
                <button type="button" className="link hint" onClick={() => switchMode("eight")}>
                  {EIGHT_LINK}
                </button>
              </p>

              {!locked && (
                <section className="cork mt-2">
                  <h3 className="item-title">{SHORT_TITLE}</h3>
                  <p className="mt-1">{SHORT_HOW}</p>
                  <button
                    type="button"
                    onClick={loadShortDebate}
                    disabled={busyPrep}
                    className="btn btn-secondary mt-4 w-full sm:w-auto"
                  >
                    {prep.state === "fetching" ? SHORT_FETCHING : SHORT_BUTTON}
                  </button>
                </section>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p>{EIGHT_HOW}</p>
              <p>
                <button type="button" className="link hint" onClick={() => switchMode("one")}>
                  {ONE_LINK}
                </button>
              </p>
            </div>
          )}

          <h2 className="section-title mt-6">The ballot</h2>
          <label className="label flex flex-col gap-2">
            Motion
            <textarea
              required
              rows={2}
              value={motion}
              onChange={(e) => setMotion(e.target.value)}
              className="field"
            />
          </label>
          <label className="label flex flex-col gap-2">
            Info slide (optional)
            <textarea
              rows={3}
              value={infoSlide}
              onChange={(e) => setInfoSlide(e.target.value)}
              className="field"
            />
          </label>
          <div className="grid gap-6 md:grid-cols-2">
            <label className="label flex flex-col gap-2">
              <span>
                <span className="side-prop">Prop</span> team name
              </span>
              <input
                required
                value={propTeam}
                onChange={(e) => setPropTeam(e.target.value)}
                className="field"
              />
            </label>
            <label className="label flex flex-col gap-2">
              <span>
                <span className="side-opp">Opp</span> team name
              </span>
              <input
                required
                value={oppTeam}
                onChange={(e) => setOppTeam(e.target.value)}
                className="field"
              />
            </label>
          </div>

          <h2 className="section-title mt-6">Speakers, in speaking order</h2>
          <ol className="flex flex-col">
            {POSITIONS.map(({ position, label }, i) => (
              <li
                key={position}
                className={`grid gap-4 border-t border-rule py-5 ${
                  mode === "eight" ? "md:grid-cols-2 md:items-start" : ""
                }`}
              >
                <label
                  className={`label flex flex-col gap-2 ${mode === "one" ? "md:max-w-md" : ""}`}
                >
                  <span>
                    <span className={`side-${sideOf(position)}`}>{label}</span>: first name
                  </span>
                  <input
                    required
                    autoComplete="off"
                    value={names[i]}
                    onChange={(e) => setName(i, e.target.value)}
                    className="field"
                  />
                </label>
                {mode === "eight" && (
                  <label className="label flex flex-col gap-2">
                    Audio file
                    <input
                      type="file"
                      accept={ACCEPT}
                      onChange={(e) => pickFile(i, e.target.files?.[0] ?? null)}
                      className="file"
                    />
                  </label>
                )}
                {mode === "eight" && fileErrors[i] && (
                  <Warning role="alert" className="md:col-span-2">
                    <p>{fileErrors[i]}</p>
                  </Warning>
                )}
              </li>
            ))}
          </ol>

          <h2 className="section-title mt-6">Settings</h2>
          <fieldset className="flex flex-col gap-1">
            <legend className="label">Fixes per speaker</legend>
            <div className="flex flex-wrap gap-2">
              {([1, 2, 3] as const).map((n) => (
                <label key={n} className="choice">
                  <input
                    type="radio"
                    name="fixes"
                    checked={fixes === n}
                    onChange={() => setFixes(n)}
                  />
                  {n}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1">
            <legend className="label">Feedback length</legend>
            <div className="flex flex-wrap gap-2">
              <label className="choice">
                <input
                  type="radio"
                  name="length"
                  checked={length === "short"}
                  onChange={() => setLength("short")}
                />
                Short
              </label>
              <label className="choice">
                <input
                  type="radio"
                  name="length"
                  checked={length === "full"}
                  onChange={() => setLength("full")}
                />
                Full
              </label>
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-1">
            <legend className="label">Scores in the PDF</legend>
            <div className="flex flex-wrap gap-2">
              <label className="choice">
                <input
                  type="radio"
                  name="scores"
                  checked={scoresInPdf}
                  onChange={() => setScoresInPdf(true)}
                />
                Yes
              </label>
              <label className="choice">
                <input
                  type="radio"
                  name="scores"
                  checked={!scoresInPdf}
                  onChange={() => setScoresInPdf(false)}
                />
                No
              </label>
            </div>
          </fieldset>

          <label className="mt-4 flex items-start gap-3">
            <input
              type="checkbox"
              required
              checked={consentAt !== null}
              onChange={(e) => setConsentAt(e.target.checked ? new Date().toISOString() : null)}
              className="mt-1"
            />
            <span>
              {CONSENT}{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="link">
                {CONSENT_LINK}
              </a>
            </span>
          </label>
        </fieldset>

        {!locked && (
          <button
            type="submit"
            disabled={!complete}
            className="btn btn-primary w-full sm:w-auto sm:self-start sm:px-12"
          >
            {JUDGE}
          </button>
        )}
        {!locked && consentAt === null && <p className="hint -mt-2">{TICK_FIRST}</p>}
        {!locked && consentAt !== null && !complete && missing.length > 0 && (
          <p className="hint -mt-2">{stillNeeded(missing)}</p>
        )}
      </form>

      {showProgress && (
        <section className="panel nr-arrive mt-10 flex flex-col gap-4" aria-live="polite">
          <h2 className="section-title">Progress</h2>
          <p className="lead">
            {phase === "saving" && "Saving the ballot…"}
            {phase === "uploading" &&
              (mode === "one" ? (
                <>
                  Uploading the recording… <span className="pct">{fullPct}%</span>
                </>
              ) : (
                "Uploading the recordings…"
              ))}
            {phase === "starting" && "Starting the judge…"}
            {phase === "limit" && "Ballot and recordings saved. Judging hasn't started."}
            {phase === "form" && roundId && "Ballot saved."}
          </p>
          {mode === "one" ? (
            (phase === "uploading" || fullUpload !== "waiting") && (
              <>
                <Meter pct={fullUpload === "done" ? 100 : fullPct} label="Uploading" />
                {/* While it uploads, the line above already says so */}
                {fullUpload !== "uploading" && <p className="hint">{UPLOAD_WORDS[fullUpload]}</p>}
              </>
            )
          ) : (
            <Stage stack={false} prop={progressFor(propSlots)} opp={progressFor(oppSlots)} />
          )}
        </section>
      )}

      {error && (
        <Warning role="alert" className="nr-arrive mt-6">
          <p>{error}</p>
        </Warning>
      )}

      {phase === "limit" && limitInfo && roundId && (
        <div ref={limitRef} className="mt-6 flex flex-col items-start gap-4">
          <PlanLimitBox
            used={limitInfo.used}
            limit={limitInfo.limit}
            resetsOn={limitInfo.resetsOn}
            upgraded={upgraded}
            onUpgraded={() => setUpgraded(true)}
          />
          {upgraded && (
            <button
              type="button"
              onClick={startAgain}
              disabled={restarting}
              className="btn btn-primary"
            >
              {restarting ? STARTING : START}
            </button>
          )}
        </div>
      )}

      {phase === "form" && roundId && (someFailed || !speechesSaved) && (
        <button
          type="button"
          onClick={() => send(uploads)}
          className="btn btn-secondary mt-4 w-full"
        >
          {speechesSaved ? "Upload again" : "Try again"}
        </button>
      )}
    </div>
  );
}
