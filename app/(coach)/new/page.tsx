"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { POSITIONS, codeFor, sideOf, speechName } from "@/lib/positions";
import { sendStart } from "@/lib/start";
import PlanLimitBox from "@/components/PlanLimitBox";
import SpeechTag from "@/components/ui/SpeechTag";
import Stage from "@/components/ui/Stage";
import Warning from "@/components/ui/Warning";

// Umair's wording from WORDING.md ("New round page") where it has a line.
// Strings marked TODO: wording are not in WORDING.md and are still placeholders.

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = "audio/*,.mp3,.m4a,.wav,.aac";

type UploadState = "waiting" | "uploading" | "done" | "failed";
type Phase = "form" | "saving" | "uploading" | "starting" | "limit";
type Limit = { used: number | null; limit: number | null; resetsOn: string | null };

const TEST_DEBATE_TITLE = "No recording? Download our test debate.";
const TEST_DEBATE_HOW = "Upload the 8 files here like any round. It counts as one of your rounds.";
const CONSENT = "I have permission to record these speakers.";
const CONSENT_LINK = "How we use the recordings";
const TICK_FIRST = "Tick the permission box to judge this round.";
// TODO: wording. Not in WORDING.md: the one-recording tip, the Start judging
// button after an upgrade, the upload states and the save and upload errors.
const ONE_RECORDING =
  "Only have one recording of the whole debate? Debrief needs one file per speech. Cut it into 8 parts first (Audacity is free), save each as MP3, and attach them here.";
const START = "Start judging";
const STARTING = "Starting…";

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
  const [fixes, setFixes] = useState<1 | 2 | 3>(3);
  const [length, setLength] = useState<"short" | "full">("full");
  const [scoresInPdf, setScoresInPdf] = useState(false);
  const [consentAt, setConsentAt] = useState<string | null>(null);

  // Sending it
  const [phase, setPhase] = useState<Phase>("form");
  const [roundId, setRoundId] = useState<string | null>(null);
  const [speechesSaved, setSpeechesSaved] = useState(false);
  const [uploads, setUploads] = useState<UploadState[]>(emptyRow<UploadState>("waiting"));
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

  const locked = roundId !== null || phase !== "form";

  const complete =
    motion.trim() !== "" &&
    propTeam.trim() !== "" &&
    oppTeam.trim() !== "" &&
    names.every((n) => n.trim() !== "") &&
    files.every((f, i) => f !== null && fileErrors[i] === "") &&
    consentAt !== null;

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
        })
        .select("id")
        .single();
      if (error || !data) {
        console.error("Round not saved:", error?.message);
        setError("We couldn't save your ballot. Check your internet and press Judge again.");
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

    // c) The 8 files, three at a time, skipping any already done
    setPhase("uploading");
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
  const someFailed = uploads.some((s) => s === "failed");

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

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="page-title">New round</h1>

      {!locked && (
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
                className="grid gap-4 border-t border-rule py-5 md:grid-cols-2 md:items-start"
              >
                <label className="label flex flex-col gap-2">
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
                <label className="label flex flex-col gap-2">
                  Audio file
                  <input
                    type="file"
                    accept={ACCEPT}
                    onChange={(e) => pickFile(i, e.target.files?.[0] ?? null)}
                    className="file"
                  />
                </label>
                {fileErrors[i] && (
                  <Warning role="alert" className="md:col-span-2">
                    <p>{fileErrors[i]}</p>
                  </Warning>
                )}
              </li>
            ))}
          </ol>
          <p className="hint border-t border-rule pt-5">{ONE_RECORDING}</p>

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
            Judge
          </button>
        )}
        {!locked && consentAt === null && <p className="hint -mt-2">{TICK_FIRST}</p>}
      </form>

      {showProgress && (
        <section className="mt-10 flex flex-col gap-4" aria-live="polite">
          <h2 className="section-title">Progress</h2>
          <p className="lead">
            {phase === "saving" && "Saving the ballot…"}
            {phase === "uploading" && "Uploading the recordings…"}
            {phase === "starting" && "Starting the judge…"}
            {phase === "limit" && "Ballot and recordings saved. Judging hasn't started."}
            {phase === "form" && roundId && "Ballot saved."}
          </p>
          <Stage stack={false} prop={progressFor(propSlots)} opp={progressFor(oppSlots)} />
        </section>
      )}

      {error && (
        <Warning role="alert" className="mt-6">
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
