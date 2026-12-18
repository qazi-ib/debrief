"use client";

// /sample: the one judged debate anyone can open, signed in or not. It comes
// from supabase.rpc('get_sample_round') and is shown with the review screen's
// sample mode (SampleReview.tsx): nothing is saved, scores can be changed,
// the style-gap check reacts, quotes and shaky lines play from
// sample_audio_url, and the dissent shows. No Approve, Reject or Delete.
//
// PLAN.md names the function and the columns (is_sample, sample_audio_url,
// sample_result) but not the exact shape of the answer, so read() below takes
// what it finds and never crashes on an odd body. Nothing back: the
// "ready soon" note, as before.

// The review screen's layout lives with the coach pages; /sample is outside
// that folder, so it brings the same styles in itself.
import "@/app/(coach)/coach.css";
import "./sample.css";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Menu from "@/components/Menu";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import EmptyState from "@/components/ui/EmptyState";
import Loading from "@/components/ui/Loading";
import Warning from "@/components/ui/Warning";
import SampleReview from "@/app/(coach)/rounds/[id]/review/SampleReview";
import type { SampleInput } from "@/app/(coach)/rounds/[id]/review/ReviewScreen";

// TODO: wording. Not in WORDING.md yet; written in its voice.
const TOP_LINE = "Sample: a World Schools debate, judged by Debrief. Nothing here is saved.";
const LOAD_FAILED = "We couldn't load the sample debate.";
const LOAD_FAILED_NEXT = "Check your internet, then refresh the page to try again.";

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "empty" }
  | { kind: "ok"; sample: SampleInput };

type Obj = Record<string, unknown>;

function obj(x: unknown): Obj | null {
  if (typeof x === "string") {
    try {
      return obj(JSON.parse(x));
    } catch {
      return null;
    }
  }
  if (Array.isArray(x)) return obj(x[0]);
  return x && typeof x === "object" ? (x as Obj) : null;
}

function list(x: unknown): unknown[] | null {
  if (typeof x === "string") {
    try {
      return list(JSON.parse(x));
    } catch {
      return null;
    }
  }
  return Array.isArray(x) ? x : null;
}

// Only a full web address can be played; anything else means no play buttons.
function audioAddress(...xs: unknown[]): string | null {
  for (const x of xs) {
    if (typeof x === "string" && /^https:\/\//i.test(x.trim())) return x.trim();
  }
  return null;
}

/** The function's answer as the review screen's sample input, or null for nothing to show. */
function read(data: unknown): SampleInput | null {
  const top = obj(data);
  if (!top) return null;
  // Either { round, speeches, words, sample_audio_url } or the round's own
  // row with its speeches (and anything else) inside it.
  const round = obj(top.round) ?? top;
  // sample_result may hold the judged round itself, or the judge's output.
  const result = obj(top.sample_result) ?? obj(round.sample_result);
  const inner = result && (result.round || result.speeches) ? result : null;
  const innerRound = inner ? (obj(inner.round) ?? inner) : null;

  const speeches =
    list(top.speeches) ?? list(round.speeches) ?? list(inner?.speeches) ?? [];
  const transcript = obj(top.round_transcripts) ?? obj(top.transcript) ?? obj(round.round_transcripts);
  const words =
    list(top.words) ?? list(round.words) ?? list(transcript?.words) ?? list(inner?.words) ?? [];

  const merged: Obj = { ...(innerRound ?? {}), ...round };
  if (merged.ai_output == null && result && !inner) merged.ai_output = result;
  if (merged.ai_output == null && innerRound?.ai_output != null) merged.ai_output = innerRound.ai_output;

  // A round with no speeches and no judge's output is not ready to show.
  if (speeches.length === 0 && merged.ai_output == null) return null;

  return {
    round: merged as SampleInput["round"],
    speeches: speeches.filter((s): s is SampleInput["speeches"][number] => !!obj(s)),
    words,
    audioUrl: audioAddress(
      top.sample_audio_url,
      round.sample_audio_url,
      innerRound?.sample_audio_url,
      top.audio_url,
    ),
  };
}

export default function SampleView() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => alive && setSignedIn(!!data.session))
      .catch(() => alive && setSignedIn(false));
    supabase
      .rpc("get_sample_round")
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) return setState({ kind: "error" });
        const sample = read(data);
        setState(sample ? { kind: "ok", sample } : { kind: "empty" });
      })
      .then(undefined, () => alive && setState({ kind: "error" }));
    return () => {
      alive = false;
    };
  }, []);

  const menu = signedIn === true ? <Menu /> : signedIn === false ? <PublicMenu /> : null;

  if (state.kind === "ok") {
    return (
      <>
        {menu}
        <Board>
          <div className="sample-top">
            <h1 className="page-title">Sample debate</h1>
            <p className="lead">{TOP_LINE}</p>
          </div>
          <SampleReview {...state.sample} />
          <div className="sample-end">
            {/* A coach who is already signed in has an account: their next step is their own round. */}
            {signedIn ? (
              <Link href="/new" className="btn btn-primary">
                New round
              </Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">
                Sign up free
              </Link>
            )}
          </div>
        </Board>
      </>
    );
  }

  return (
    <>
      {menu}
      <Board width="read">
        <div className="flex flex-col items-start gap-6">
          <h1 className="page-title">Sample debate</h1>
          <span className="sample-tag">Sample</span>
          {state.kind === "loading" && <Loading label="Loading the sample debate…" count={4} />}
          {state.kind === "error" && (
            <Warning role="alert" title={LOAD_FAILED}>
              <p className="mt-1">{LOAD_FAILED_NEXT}</p>
            </Warning>
          )}
          {state.kind === "empty" && (
            <EmptyState action={{ href: "/signup", label: "Sign up free" }}>
              The sample debate isn&rsquo;t ready yet. Soon you can open one judged debate here and
              see the call, the clashes and the feedback for every speaker.
            </EmptyState>
          )}
        </div>
      </Board>
    </>
  );
}
