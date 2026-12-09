"use client";

// "Download PDF" for one round. Shows nothing unless the round is approved.
// Used on /rounds/[id], and meant for Your rounds too: pass the round's id and
// the status the page already has.
//
// On tap it reads the round fresh from Supabase, makes the PDF in the browser
// and starts a download. If the download doesn't start (some iPhone browsers
// ignore it), an "Open the PDF" link opens it in a new tab instead.

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

// TODO: wording. Placeholders until WORDING.md.
const LABEL = "Download PDF";
const MAKING = "Making the PDF…";
const NOT_YET = "The PDF is ready only once the round is approved. Refresh the page.";
const NOT_FOUND = "Round not found.";
const FAILED = "Couldn't make the PDF. Check your internet and try again.";
const OPEN_LINK = "Download didn't start? Open the PDF";

export default function DownloadPdfButton({
  roundId,
  status,
}: {
  roundId: string;
  status: string | null | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const urlRef = useRef<string | null>(null);

  // Free the PDF from memory when the page closes.
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  if (status !== "approved") return null;

  async function makePdf() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const [r, s] = await Promise.all([
        supabase
          .from("rounds")
          .select(
            "status, motion, info_slide, prop_team, opp_team, approved_at, final_call, final_decision, final_team_feedback, settings",
          )
          .eq("id", roundId)
          .maybeSingle(),
        supabase
          .from("speeches")
          .select("position, speaker_name, content, strategy, final_feedback")
          .eq("round_id", roundId)
          .order("position"),
      ]);
      if (r.error?.code === "22P02" || (!r.error && !r.data)) {
        setError(NOT_FOUND);
        return;
      }
      if (r.error || s.error || !r.data) {
        setError(FAILED);
        return;
      }
      if ((r.data as { status?: unknown }).status !== "approved") {
        setError(NOT_YET);
        return;
      }

      // jsPDF loads only now, so pages stay light until someone wants a PDF.
      const { buildDebriefPdf } = await import("@/lib/pdf");
      const { blob, fileName } = buildDebriefPdf(r.data, s.data ?? []);

      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setFile({ url, name: fileName });

      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      console.error("PDF failed:", err);
      setError(FAILED);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={makePdf}
        disabled={busy}
        className="rounded bg-black px-4 py-3 font-semibold text-white disabled:opacity-60"
      >
        {busy ? MAKING : LABEL}
      </button>
      {file && !busy && (
        <a href={file.url} target="_blank" rel="noopener" className="text-sm underline">
          {OPEN_LINK}
        </a>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
