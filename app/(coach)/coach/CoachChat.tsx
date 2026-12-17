"use client";

// Ask about your debates: /coach. A chat where a signed-in coach asks about
// their own judged debates. Every question goes through /api/coach, which
// forwards it to n8n; the browser never calls n8n or a model.
//
// History lives only in this page: a refresh starts fresh. With each
// question we send the last 6 messages as plain lines ("Coach: ...",
// "Assistant: ..."), each cut to 500 characters.
//
// Voice: MediaRecorder (audio/mp4 on iPhone, audio/webm elsewhere), at most
// 30 seconds. The recording goes straight to Storage at
// {user id}/chat/{random id} (n8n deletes it once it is written out), then /api/coach { audio_path } answers with
// what it heard, which is shown in italics and sent as a normal question.
//
// TODO: wording. None of these lines are in WORDING.md yet.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import "@fontsource/noto-nastaliq-urdu/arabic-400.css";
import { supabase } from "@/lib/supabase";
import Warning from "@/components/ui/Warning";
import Answer from "./Answer";
import "./coach-chat.css";

const TITLE = "Ask about your debates";
const INTRO = "Ask about any of your judged debates, in English or Urdu.";
const NAME_SLOT = "[name]";
const EXAMPLES = [
  "Why did they win the last debate?",
  `What does ${NAME_SLOT} keep getting wrong?`,
  "Pichli debate kyun jeete?",
];
const EMPTY = "Your questions and answers show here. Tap an example above, or type your own.";
const LABEL = "Your question";
const SEND = "Send";
const WAITING = "Looking through your debates…";
const LISTENING = "Listening to your question…";
const RECORD = "Ask by voice";
const STOP = "Stop and send";
const CANCEL = "Cancel";
const SIGN_IN = "Please sign in again.";
const TOO_LONG = "That's a bit long. Try a shorter question.";
const OUR_SIDE = "Something on our side didn't work. Ask me again in a minute.";
const NOT_HEARD = "I couldn't make out any words. Try again, or type your question.";
const MIC_BLOCKED =
  "Debrief can't use your microphone. To allow it: on an iPhone, tap aA next to the web address, then Website Settings, then Microphone, and choose Allow. On Android or a laptop, tap the lock or settings icon next to the web address, turn on Microphone, then reload the page. You can still type your question below.";
const MIC_MISSING = "We couldn't find a microphone. You can still type your question below.";
const MIC_UNSUPPORTED = "This browser can't record here. You can still type your question below.";
const FOOTNOTE =
  "Answers come from AI and only use your own judged debates. Check the review page before you act on them.";

const MAX_CHARS = 1000;
const SHOW_COUNT_FROM = 850;
// n8n has 20 seconds to answer, so a voice question stays short.
const MAX_SECONDS = 30;
const HISTORY_MESSAGES = 6;
const HISTORY_CHARS = 500;

type Msg = { id: string; who: "coach" | "assistant"; text: string; heard?: boolean };
type Busy = "idle" | "asking" | "hearing";
type Fail = { message: string; signIn?: boolean };

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function historyOf(messages: Msg[]): string {
  return messages
    .slice(-HISTORY_MESSAGES)
    .map((m) => {
      const line = m.text.replace(/\s+/g, " ").trim().slice(0, HISTORY_CHARS);
      return `${m.who === "coach" ? "Coach" : "Assistant"}: ${line}`;
    })
    .join("\n");
}

function failFor(status: number, body: unknown): Fail {
  const reason =
    body && typeof body === "object" && typeof (body as Record<string, unknown>).error === "string"
      ? ((body as Record<string, unknown>).error as string)
      : "";
  if (status === 401) return { message: SIGN_IN, signIn: true };
  if (status === 400 && reason === "too_long") return { message: TOO_LONG };
  return { message: OUR_SIDE };
}

// Sends one body to /api/coach with the coach's token. Never throws.
async function callCoach(
  body: Record<string, unknown>,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; fail: Fail }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return { ok: false, fail: { message: SIGN_IN, signIn: true } };
  try {
    const res = await fetch("/api/coach", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(await res.text());
    } catch {
      parsed = null;
    }
    if (res.status === 200 && parsed && typeof parsed === "object") {
      return { ok: true, body: parsed as Record<string, unknown> };
    }
    return { ok: false, fail: failFor(res.status, parsed) };
  } catch {
    return { ok: false, fail: { message: OUR_SIDE } };
  }
}

// iPhones and iPads record mp4; everything else webm, if it can.
function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const ua = navigator.userAgent;
  const apple =
    /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const order = apple
    ? ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"]
    : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return order.find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
}

export default function CoachChat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusyState] = useState<Busy>("idle");
  // The same as busy, but read at once, so two taps can't send twice.
  const busyRef = useRef<Busy>("idle");
  const setBusy = useCallback((b: Busy) => {
    busyRef.current = b;
    setBusyState(b);
  }, []);
  const [fail, setFail] = useState<Fail | null>(null);
  const [micProblem, setMicProblem] = useState("");
  const [recording, setRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MAX_SECONDS);

  const messagesRef = useRef<Msg[]>([]);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const selectName = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const rec = useRef<{
    recorder: MediaRecorder;
    stream: MediaStream;
    audio: AudioContext | null;
    frame: number;
    timer: ReturnType<typeof setInterval>;
    send: boolean;
  } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Keep the newest message in view.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    endRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [messages, busy]);

  const stopTracks = useCallback(() => {
    const r = rec.current;
    if (!r) return;
    cancelAnimationFrame(r.frame);
    clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
    r.audio?.close().catch(() => {});
  }, []);

  // Leaving the page mid-recording lets the microphone go.
  useEffect(
    () => () => {
      const r = rec.current;
      if (r) {
        r.send = false;
        if (r.recorder.state !== "inactive") r.recorder.stop();
      }
      stopTracks();
    },
    [stopTracks],
  );

  // Asks one question. shownId: the coach's message is already in the chat
  // (a voice question), so it isn't added again.
  async function ask(question: string, shownId?: string) {
    const text = question.trim();
    if (!text || busyRef.current !== "idle") return;
    if (text.length > MAX_CHARS) {
      setFail({ message: TOO_LONG });
      return;
    }
    const before = messagesRef.current.filter((m) => m.id !== shownId);
    const history = historyOf(before);
    const id = shownId ?? newId();
    if (!shownId) {
      const mine: Msg = { id, who: "coach", text };
      messagesRef.current = [...messagesRef.current, mine];
      setMessages((all) => [...all, mine]);
      setDraft("");
    }
    setFail(null);
    setBusy("asking");

    const result = await callCoach({ question: text, history });
    const answer = result.ok && typeof result.body.answer === "string" ? result.body.answer.trim() : "";

    if (answer) {
      setMessages((all) => [...all, { id: newId(), who: "assistant", text: answer }]);
    } else {
      // Take the question back out of the chat and put it in the box, so
      // nothing the coach said is lost.
      setMessages((all) => all.filter((m) => m.id !== id));
      setDraft((now) => (now.trim() ? now : text));
      setFail(result.ok ? { message: OUR_SIDE } : result.fail);
    }
    setBusy("idle");
  }

  function pickExample(example: string) {
    if (!example.includes(NAME_SLOT)) {
      void ask(example);
      return;
    }
    // The name is the coach's to fill in: put it in the box with [name] picked.
    selectName.current = true;
    setDraft(example);
  }

  // After an example with [name] is in the box, pick [name] so typing
  // replaces it.
  useEffect(() => {
    const box = boxRef.current;
    if (!selectName.current || !box) return;
    selectName.current = false;
    const at = draft.indexOf(NAME_SLOT);
    if (at < 0) return;
    box.focus();
    box.setSelectionRange(at, at + NAME_SLOT.length);
  }, [draft]);

  async function hear(blob: Blob, mime: string) {
    setBusy("hearing");
    setFail(null);
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) {
      setFail({ message: SIGN_IN, signIn: true });
      setBusy("idle");
      return;
    }
    const path = `${userId}/chat/${newId()}`;
    const contentType = (mime || blob.type || "audio/webm").split(";")[0];
    try {
      const { error } = await supabase.storage
        .from("audio")
        .upload(path, blob, { contentType, upsert: false });
      if (error) throw error;
    } catch {
      setFail({ message: OUR_SIDE });
      setBusy("idle");
      return;
    }

    const result = await callCoach({ audio_path: path });
    const heard = result.ok && typeof result.body.heard === "string" ? result.body.heard.trim() : "";
    if (!heard) {
      setFail(result.ok ? { message: NOT_HEARD } : result.fail);
      setBusy("idle");
      return;
    }
    if (heard.length > MAX_CHARS) {
      setDraft(heard.slice(0, MAX_CHARS));
      setFail({ message: TOO_LONG });
      setBusy("idle");
      return;
    }
    const id = newId();
    const shown: Msg = { id, who: "coach", text: heard, heard: true };
    messagesRef.current = [...messagesRef.current, shown];
    setMessages((all) => [...all, shown]);
    setBusy("idle");
    await ask(heard, id);
  }

  async function startRecording() {
    setMicProblem("");
    setFail(null);
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMicProblem(MIC_UNSUPPORTED);
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setMicProblem(
        name === "NotFoundError" || name === "OverconstrainedError" ? MIC_MISSING : MIC_BLOCKED,
      );
      return;
    }

    const mime = pickMime();
    let recorder: MediaRecorder;
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setMicProblem(MIC_UNSUPPORTED);
      return;
    }

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    // The moving level: loudness drawn straight onto the bar, no re-render.
    let audio: AudioContext | null = null;
    let frame = 0;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audio = new Ctx();
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        audio.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const draw = () => {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const s of samples) sum += ((s - 128) / 128) ** 2;
          const level = Math.min(1, Math.sqrt(sum / samples.length) * 4);
          if (levelRef.current) levelRef.current.style.transform = `scaleX(${Math.max(0.04, level)})`;
          frame = requestAnimationFrame(draw);
          if (rec.current) rec.current.frame = frame;
        };
        frame = requestAnimationFrame(draw);
      }
    } catch {
      audio = null;
    }

    // Counted in quarter seconds.
    let ticks = 0;
    setSecondsLeft(MAX_SECONDS);
    const timer = setInterval(() => {
      ticks += 1;
      const left = Math.max(0, MAX_SECONDS - Math.floor(ticks / 4));
      setSecondsLeft(left);
      if (left <= 0) stopRecording(true);
    }, 250);

    rec.current = { recorder, stream, audio, frame, timer, send: true };

    recorder.onstop = () => {
      const send = rec.current?.send ?? false;
      stopTracks();
      rec.current = null;
      setRecording(false);
      if (!send) return;
      const type = recorder.mimeType || mime;
      const blob = new Blob(chunks, type ? { type } : undefined);
      if (blob.size === 0) {
        setFail({ message: NOT_HEARD });
        return;
      }
      void hear(blob, type);
    };

    recorder.start();
    setRecording(true);
  }

  function stopRecording(send: boolean) {
    const r = rec.current;
    if (!r) return;
    r.send = send;
    clearInterval(r.timer);
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void ask(draft);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Laptops: Ctrl or Cmd + Enter sends. Enter alone makes a new line.
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void ask(draft);
    }
  }

  const waiting = busy !== "idle";
  const canSend = !waiting && !recording && draft.trim().length > 0;
  const showCount = draft.length >= SHOW_COUNT_FROM;

  return (
    <div className="board-read chat">
      <header className="chat-head">
        <h1 className="page-title">{TITLE}</h1>
        <p className="hint chat-intro">{INTRO}</p>
        <ul className="chat-examples" aria-label="Example questions">
          {EXAMPLES.map((ex) => (
            <li key={ex}>
              <button
                type="button"
                className="btn btn-secondary btn-wrap chat-example"
                onClick={() => pickExample(ex)}
                disabled={waiting || recording}
              >
                {ex}
              </button>
            </li>
          ))}
        </ul>
      </header>

      <section className="chat-log" aria-label="Conversation">
        {messages.length === 0 && !waiting ? (
          <p className="chat-empty">{EMPTY}</p>
        ) : (
          <ol className="chat-list">
            {messages.map((m) => (
              <li
                key={m.id}
                className={m.who === "coach" ? "chat-msg chat-coach" : "chat-msg chat-assistant paper"}
              >
                <span className="sr-only">{m.who === "coach" ? "You said:" : "Debrief said:"}</span>
                <div className={m.heard ? "chat-text chat-heard" : "chat-text"}>
                  <Answer text={m.text} />
                </div>
              </li>
            ))}
            {waiting && (
              <li className="chat-msg chat-assistant paper chat-waiting" role="status">
                <span className="chat-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                {busy === "hearing" ? LISTENING : WAITING}
              </li>
            )}
          </ol>
        )}
        <div ref={endRef} />
      </section>

      {fail && (
        <Warning role="alert" className="chat-alert">
          <p>
            {fail.message}{" "}
            {fail.signIn && (
              <Link href="/signin" className="link">
                Sign in
              </Link>
            )}
          </p>
        </Warning>
      )}

      {micProblem && (
        <Warning role="alert" className="chat-alert">
          <p>{micProblem}</p>
        </Warning>
      )}

      <form className="chat-form" onSubmit={onSubmit}>
        <label htmlFor="chat-box" className="label">
          {LABEL}
        </label>
        <textarea
          id="chat-box"
          ref={boxRef}
          className="field chat-box"
          rows={3}
          maxLength={MAX_CHARS}
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, MAX_CHARS))}
          onKeyDown={onKeyDown}
          dir="auto"
          aria-describedby={showCount ? "chat-count" : undefined}
        />
        {showCount && (
          <p id="chat-count" className="hint chat-count" aria-live="polite">
            {draft.length.toLocaleString("en-US")} of 1,000 characters
          </p>
        )}

        {recording ? (
          <div className="chat-rec" role="group" aria-label="Recording">
            <p className="chat-rec-line">
              <span className="chat-rec-dot" aria-hidden="true" />
              Recording. {secondsLeft} seconds left.
            </p>
            <span className="chat-level" aria-hidden="true">
              <span ref={levelRef} className="chat-level-bar" />
            </span>
            <div className="chat-actions">
              <button type="button" className="btn btn-primary" onClick={() => stopRecording(true)}>
                {STOP}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => stopRecording(false)}>
                {CANCEL}
              </button>
            </div>
          </div>
        ) : (
          <div className="chat-actions">
            <button type="submit" className="btn btn-primary" disabled={!canSend}>
              {SEND}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void startRecording()}
              disabled={waiting}
            >
              <svg
                className="chat-mic"
                viewBox="0 0 24 24"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
              </svg>
              {RECORD}
            </button>
          </div>
        )}
      </form>

      <p className="hint chat-foot">{FOOTNOTE}</p>
    </div>
  );
}
