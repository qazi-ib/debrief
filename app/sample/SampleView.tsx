"use client";

// The open judged debate on /sample. Calls get_sample_round() (open to
// visitors, PLAN.md section 4) and hands what comes back to the review
// screen's sample mode. Nothing is saved, and no one needs to sign in.
//
// PLAN.md doesn't spell out the shape get_sample_round() returns, so this
// reads it loosely: one object (or a one-row list) holding either
//   { round: {...}, speeches: [...], words: [...], sample_audio_url }
// or a rounds row with speeches (and words) inside it. If nothing usable
// comes back, the page keeps its "ready soon" note.

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import Warning from "@/components/ui/Warning";
import SampleReview, {
  type SampleReviewProps,
} from "@/app/(coach)/rounds/[id]/review/SampleReview";

// TODO: wording. Not in WORDING.md yet; written in its voice.
const LABEL = "Sample: a public World Schools debate (WSDC).";
const NOT_SAVED = "Nothing here is saved.";
const NOT_READY =
  "The sample debate isn\u2019t ready yet. Soon you can open one judged debate here and see the call, the clashes and the feedback for every speaker.";
const LOAD_FAILED = "We couldn\u2019t load the sample debate. Check your internet and try again.";

type Shown =
  | { state: "loading" }
  | { state: "none" }
  | { state: "error" }
  | { state: "ok"; sample: SampleReviewProps };

type Obj = Record<string, unknown>;

function asObject(raw: unknown): Obj | null {
  let value = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (Array.isArray(value)) value = value[0];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Obj) : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

// Turns whatever get_sample_round() sent into SampleReview's props, or null
// when there is no sample to show.
export function readSample(raw: unknown): SampleReviewProps | null {
  const top = asObject(raw);
  if (!top) return null;
  const round = asObject(top.round) ?? top;

  const list = Array.isArray(top.speeches)
    ? top.speeches
    : Array.isArray(round.speeches)
      ? round.speeches
      : [];
  const speeches = list
    .map((s) => asObject(s))
    .filter((s): s is Obj => s !== null && Number.isInteger(s.position))
    // Speakers show as roles: never pass a name on.
    .map(({ speaker_name: _name, ...rest }) => {
      void _name;
      return rest as unknown as SampleReviewProps["speeches"][number];
    });
  if (speeches.length === 0) return null;

  const transcript = asObject(top.transcript) ?? asObject(round.transcript);
  const words = top.words ?? round.words ?? transcript?.words;
  const audioUrl = text(top.sample_audio_url) ?? text(round.sample_audio_url);

  // If the judge's answer only came as sample_result, use it as ai_output.
  const roundProps = { ...round } as Obj;
  delete roundProps.speeches;
  delete roundProps.words;
  delete roundProps.transcript;
  if (roundProps.ai_output == null && roundProps.sample_result != null) {
    roundProps.ai_output = roundProps.sample_result;
  }

  return {
    round: roundProps as SampleReviewProps["round"],
    speeches,
    words,
    audioUrl,
  };
}

export default function SampleView() {
  const [shown, setShown] = useState<Shown>({ state: "loading" });

  const load = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc("get_sample_round");
      if (error) {
        setShown({ state: "error" });
        return;
      }
      const sample = readSample(data);
      setShown(sample ? { state: "ok", sample } : { state: "none" });
    } catch {
      setShown({ state: "error" });
    }
  }, []);

  useEffect(() => {
    // The call answers after the first paint, so this never sets state
    // during render.
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-start gap-3">
        <h1 className="page-title">Sample debate</h1>
        {shown.state === "ok" ? (
          <>
            <p className="note-box">{NOT_SAVED}</p>
            <p className="lead">{LABEL}</p>
          </>
        ) : (
          shown.state !== "loading" && <span className="sample-tag">Sample</span>
        )}
      </div>

      {shown.state === "loading" && (
        <Loading label="Loading the sample debate…" shape="blocks" count={3} />
      )}

      {shown.state === "none" && (
        <EmptyState action={{ href: "/signup", label: "Sign up free" }}>{NOT_READY}</EmptyState>
      )}

      {shown.state === "error" && (
        <Warning role="alert">
          <p>{LOAD_FAILED}</p>
          <button
            type="button"
            className="btn mt-3"
            onClick={() => {
              setShown({ state: "loading" });
              void load();
            }}
          >
            Try again
          </button>
        </Warning>
      )}

      {shown.state === "ok" && <SampleReview {...shown.sample} />}
    </div>
  );
}
