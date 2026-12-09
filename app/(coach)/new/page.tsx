"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { POSITIONS, speechName } from "@/lib/positions";
import { karachiDate } from "@/lib/time";

// TODO: wording. Every message on this page is a placeholder until WORDING.md.

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = "audio/*,.mp3,.m4a,.wav,.aac";

type UploadState = "waiting" | "uploading" | "done" | "failed";
type Phase = "form" | "saving" | "uploading" | "starting";

function checkFile(file: File): string {
  if (!file.type.startsWith("audio/")) return "This isn't an audio file.";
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

export default function NewRoundPage() {
  const router = useRouter();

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
    const problem = file ? checkFile(file) : "";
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
    setPhase("starting");
    const { data: fresh } = await supabase.auth.getSession();
    const token = fresh.session?.access_token ?? session.access_token;
    let status = 0;
    let body: Record<string, unknown> = {};
    try {
      const res = await fetch("/api/start", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ round_id: id, retry: false }),
      });
      status = res.status;
      try {
        const parsed = await res.json();
        if (parsed && typeof parsed === "object") body = parsed as Record<string, unknown>;
      } catch {
        // Not JSON. The status is enough.
      }
    } catch (err) {
      console.error("Could not reach /api/start:", err);
      status = 0;
    }

    if (status === 200) {
      router.push(`/rounds/${id}`);
      return;
    }
    if (status === 402) {
      const used = body.used;
      const limit = body.limit;
      const resetsOn = typeof body.resets_on === "string" ? karachiDate(body.resets_on) : "";
      if (used !== undefined && limit !== undefined && resetsOn) {
        setError(`You've used ${used} of ${limit} rounds this month. They come back on ${resetsOn}.`);
      } else {
        setError("You've used all your rounds for this month.");
      }
      setPhase("starting");
      return;
    }
    router.push(`/rounds/${id}?start=${status}`);
  }

  const showProgress = roundId !== null || phase !== "form";
  const someFailed = uploads.some((s) => s === "failed");
  const blockedByLimit = phase === "starting" && error !== "";

  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">New round</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (complete && !locked) send(uploads);
        }}
        className="flex flex-col gap-4"
      >
        <fieldset disabled={locked} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            Motion
            <textarea
              required
              rows={2}
              value={motion}
              onChange={(e) => setMotion(e.target.value)}
              className="border p-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            Info slide (optional)
            <textarea
              rows={3}
              value={infoSlide}
              onChange={(e) => setInfoSlide(e.target.value)}
              className="border p-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            Prop team name
            <input
              required
              value={propTeam}
              onChange={(e) => setPropTeam(e.target.value)}
              className="border p-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            Opp team name
            <input
              required
              value={oppTeam}
              onChange={(e) => setOppTeam(e.target.value)}
              className="border p-2"
            />
          </label>

          <h2 className="mt-2 font-semibold">Speakers, in speaking order</h2>
          {POSITIONS.map(({ position, label }, i) => (
            <div key={position} className="flex flex-col gap-1 border-t pt-3">
              <label className="flex flex-col gap-1">
                {label}: first name
                <input
                  required
                  autoComplete="off"
                  value={names[i]}
                  onChange={(e) => setName(i, e.target.value)}
                  className="border p-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                Audio file
                <input
                  type="file"
                  accept={ACCEPT}
                  onChange={(e) => pickFile(i, e.target.files?.[0] ?? null)}
                />
              </label>
              {fileErrors[i] && (
                <p role="alert" className="text-red-700">
                  {fileErrors[i]}
                </p>
              )}
            </div>
          ))}

          <h2 className="mt-2 font-semibold">Settings</h2>
          <fieldset className="flex flex-col gap-1">
            <legend>Fixes per speaker</legend>
            <div className="flex gap-4">
              {([1, 2, 3] as const).map((n) => (
                <label key={n} className="flex items-center gap-1">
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
            <legend>Feedback length</legend>
            <div className="flex gap-4">
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  name="length"
                  checked={length === "short"}
                  onChange={() => setLength("short")}
                />
                Short
              </label>
              <label className="flex items-center gap-1">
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
            <legend>Scores in the PDF</legend>
            <div className="flex gap-4">
              <label className="flex items-center gap-1">
                <input
                  type="radio"
                  name="scores"
                  checked={scoresInPdf}
                  onChange={() => setScoresInPdf(true)}
                />
                Yes
              </label>
              <label className="flex items-center gap-1">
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

          <label className="mt-2 flex items-start gap-2">
            <input
              type="checkbox"
              required
              checked={consentAt !== null}
              onChange={(e) => setConsentAt(e.target.checked ? new Date().toISOString() : null)}
              className="mt-1"
            />
            <span>
              I have permission to record these speakers.{" "}
              <a href="/privacy" target="_blank" rel="noopener" className="underline">
                Privacy
              </a>
            </span>
          </label>
        </fieldset>

        {!locked && (
          <button
            type="submit"
            disabled={!complete}
            className="border p-3 font-semibold disabled:opacity-40"
          >
            Judge
          </button>
        )}
      </form>

      {showProgress && (
        <section className="mt-6 flex flex-col gap-2 border-t pt-4" aria-live="polite">
          <h2 className="font-semibold">Progress</h2>
          <p>
            {phase === "saving" && "Saving the ballot…"}
            {phase === "uploading" && "Uploading the recordings…"}
            {phase === "starting" && !blockedByLimit && "Starting the judge…"}
            {phase === "form" && roundId && "Ballot saved."}
          </p>
          <ul className="flex flex-col gap-1">
            {POSITIONS.map(({ position }, i) => (
              <li key={position}>
                {speechName(position, names[i].trim())}: {UPLOAD_WORDS[uploads[i]]}
              </li>
            ))}
          </ul>
        </section>
      )}

      {error && (
        <p role="alert" className="mt-4 text-red-700">
          {error}
        </p>
      )}

      {phase === "form" && roundId && (someFailed || !speechesSaved) && (
        <button
          type="button"
          onClick={() => send(uploads)}
          className="mt-3 border p-3 font-semibold"
        >
          {speechesSaved ? "Upload again" : "Try again"}
        </button>
      )}
    </>
  );
}
