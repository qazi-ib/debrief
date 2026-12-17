// Finding things in a one-recording round: where a quote was said, and the
// shaky lines and Urdu that n8n marked in each speech.
//
// round_transcripts.words is [[start_ms, end_ms, confidence, speaker, text], ...]
// (PLAN.md section 4). speeches.shaky is [{start_ms, end_ms, text, confidence}],
// speeches.urdu is [{start_ms, end_ms, text}]. An AI and a speech-to-text
// service write these, so anything may be missing or the wrong shape. Nothing
// here throws: odd entries are skipped.

export type Word = { start: number; end: number; text: string };

export type Spot = { start: number | null; end: number | null; text: string };

// What findQuote learnt about one quote.
//   found:     said word for word in that speech, starting at startMs
//   not_found: the speech has words, but not this quote word for word
//   no_times:  nothing to search (an 8-file round, or the speech has no times)
export type QuoteMatch =
  | { kind: "found"; startMs: number }
  | { kind: "not_found" }
  | { kind: "no_times" };

function num(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x))) return Number(x);
  return null;
}

// round_transcripts.words as a clean list, in time order.
export function readWords(raw: unknown): Word[] {
  if (!Array.isArray(raw)) return [];
  const out: Word[] = [];
  for (const w of raw) {
    if (!Array.isArray(w)) continue;
    const start = num(w[0]);
    const end = num(w[1]);
    const text = typeof w[4] === "string" ? w[4] : "";
    if (start === null || text.trim() === "") continue;
    out.push({ start, end: end ?? start, text });
  }
  return out.sort((a, b) => a.start - b.start);
}

// speeches.shaky or speeches.urdu as a clean list, in time order.
export function readSpots(raw: unknown): Spot[] {
  if (!Array.isArray(raw)) return [];
  const out: Spot[] = [];
  for (const s of raw) {
    if (!s || typeof s !== "object" || Array.isArray(s)) continue;
    const o = s as Record<string, unknown>;
    const text = typeof o.text === "string" ? o.text.trim() : "";
    if (!text) continue;
    out.push({ start: num(o.start_ms), end: num(o.end_ms), text });
  }
  return out.sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
}

// Words as plain tokens: capitals, punctuation and accents ignored.
// "Don't," -> ["dont"]; "well-known" -> ["well", "known"]. Letters of any
// script (Urdu included) and digits are kept.
export function tokens(text: string): string[] {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’‘`ʼ]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

// The whole recording as tokens, built once per round. Each token remembers
// the start of the word it came from, so a match can give that word's time.
export type WordIndex = { tokens: string[]; starts: number[] };

export function indexWords(words: Word[]): WordIndex {
  const index: WordIndex = { tokens: [], starts: [] };
  for (const w of words) {
    for (const t of tokens(w.text)) {
      index.tokens.push(t);
      index.starts.push(w.start);
    }
  }
  return index;
}

// Where `quote` was said inside one speech, word for word.
// Only words that start inside [startMs, endMs] are searched.
export function findQuote(
  index: WordIndex,
  quote: string,
  startMs: number | null | undefined,
  endMs: number | null | undefined,
): QuoteMatch {
  if (index.tokens.length === 0 || startMs == null || endMs == null || endMs <= startMs) {
    return { kind: "no_times" };
  }
  const want = tokens(quote);
  if (want.length === 0) return { kind: "not_found" };

  const { tokens: have, starts } = index;
  outer: for (let i = 0; i + want.length <= have.length; i++) {
    if (starts[i] < startMs) continue;
    if (starts[i] > endMs) break; // words are in time order
    for (let j = 0; j < want.length; j++) {
      if (have[i + j] !== want[j] || starts[i + j] > endMs) continue outer;
    }
    return { kind: "found", startMs: starts[i] };
  }
  return { kind: "not_found" };
}

// Where to start playing: 1 second before, never below 0. In seconds.
export function playFromSeconds(ms: number): number {
  return Math.max(0, ms - 1000) / 1000;
}

// 75000 -> "1:15"; 3725000 -> "1:02:05".
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
