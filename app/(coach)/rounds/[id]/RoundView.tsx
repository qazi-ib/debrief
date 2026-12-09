"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { speechName } from "@/lib/positions";
import { karachiDateTime } from "@/lib/time";
import DownloadPdfButton from "@/components/DownloadPdfButton";

// TODO: wording. Every message on this page is a placeholder until WORDING.md.

const STATUS_WORDS: Record<string, string> = {
  draft: "Saved, waiting to start.",
  transcribing: "Turning the speeches into text.",
  judging: "Judging the round.",
  ready: "Ready for you to review.",
  needs_review: "Ready, but needs a full review.",
  approved: "Approved.",
  rejected: "Rejected.",
  failed: "Something went wrong with this round.",
  cancelled: "Cancelled.",
  deleted: "Deleted.",
};

// What happened when we asked n8n to start (from ?start=).
const START_WORDS: Record<string, string> = {
  "0": "We couldn't reach our server to start judging. Your ballot and files are saved.",
  "401": "You were signed out before judging could start. Sign in again. Your ballot and files are saved.",
  "403": "This round doesn't belong to your account, so it can't be started.",
  "409": "This round can't be started right now.",
  "500": "Something on our side didn't work. Nothing is lost.",
  "504": "Something on our side didn't work. Nothing is lost.",
};
const START_FALLBACK = "Judging didn't start. Your ballot and files are saved.";

// Rounds that won't change on their own any more.
const SETTLED = ["approved", "rejected", "cancelled", "deleted"];

type Round = { status: string; status_at: string | null; ai_output: unknown };
type Speech = { position: number; speaker_name: string; transcript_status: string | null };

export default function RoundView() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const start = useSearchParams().get("start");

  const [round, setRound] = useState<Round | null>(null);
  const [speeches, setSpeeches] = useState<Speech[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function load() {
      const [r, s] = await Promise.all([
        supabase.from("rounds").select("status, status_at, ai_output").eq("id", id).maybeSingle(),
        supabase
          .from("speeches")
          .select("position, speaker_name, transcript_status")
          .eq("round_id", id)
          .order("position"),
      ]);
      if (!alive) return;

      let keepGoing = true;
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
        setLoadError(false);
        setRound(r.data as Round);
        if (!s.error && s.data) setSpeeches(s.data as Speech[]);
        if (SETTLED.includes((r.data as Round).status)) keepGoing = false;
      }
      setLoaded(true);
      if (keepGoing) timer = setTimeout(load, 5000);
    }

    load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [id]);

  const startMessage =
    start && start !== "200" ? (START_WORDS[start] ?? START_FALLBACK) : "";

  if (notFound) {
    return <h1 className="text-xl font-semibold">Round not found</h1>;
  }

  const done = speeches.filter((s) => s.transcript_status === "done").length;

  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Round</h1>

      {startMessage && (
        <p role="alert" className="mb-4 text-red-700">
          {startMessage}
        </p>
      )}

      {!loaded && <p>Loading…</p>}
      {loadError && <p className="text-red-700">We couldn&apos;t refresh this round. Trying again…</p>}

      {round && (
        <>
          <p>
            <strong>Status:</strong> {STATUS_WORDS[round.status] ?? round.status}
          </p>
          {(round.status === "ready" || round.status === "needs_review") && (
            <p className="my-3">
              <Link href={`/rounds/${id}/review`} className="font-semibold underline">
                Review the draft
              </Link>
            </p>
          )}
          {round.status === "approved" && (
            <div className="my-3">
              <DownloadPdfButton roundId={id} status={round.status} />
            </div>
          )}
          {round.status_at && (
            <p className="text-sm">Last change: {karachiDateTime(round.status_at)}</p>
          )}
          <p className="mt-2">Transcripts done: {done} of 8</p>

          {speeches.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1">
              {speeches.map((s) => (
                <li key={s.position}>
                  {speechName(s.position, s.speaker_name)}: {s.transcript_status ?? "waiting"}
                </li>
              ))}
            </ul>
          )}

          {round.ai_output != null && (
            <>
              <h2 className="mt-6 font-semibold">The judge&apos;s result (raw)</h2>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words border p-2 text-xs">
                {JSON.stringify(round.ai_output, null, 2)}
              </pre>
            </>
          )}
        </>
      )}
    </>
  );
}
