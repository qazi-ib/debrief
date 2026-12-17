// The Debrief PDF, made in the browser from an approved round.
// PLAN.md section 5 item 3.
//
// Page 1: the decision, then the dissent ("What a judge on the other side
// would say") when the coach kept the AI's call. Page 2: case feedback. Then
// one page per speaker, in speaking order. Content and strategy only if the coach chose them, and never
// a team sum, a total, the confidence, a flag or "Check me here".
//
// Every field may be missing or the wrong shape: anything empty is left out,
// heading and all. Nothing here throws on odd data.
//
// Colour is used lightly, on white (DESIGN.md): brass rules, Prop blue and
// Opp red only beside a "Prop" or "Opp" label or a speech code, teal for the
// dissent's heading. Everything long stays in ink.
//
// Import this file with a dynamic import() so jsPDF loads only when a coach
// taps Download PDF.

import { jsPDF } from "jspdf";
import { codeFor } from "@/lib/positions";
import { fixesPerSpeaker } from "@/lib/feedback";
import { formatNumber } from "@/lib/scores";
import { karachiDate } from "@/lib/time";

// TODO: wording. WORDING.md gives only "Content and strategy only. Style is
// your coach's." The other headings below are still placeholders.
const W = {
  title: "Debrief",
  motion: "Motion",
  infoSlide: "Info slide",
  prop: "Prop",
  opp: "Opp",
  approved: "Approved",
  decision: (team: string) => `Decision: ${team} wins`,
  // The same heading as the review page.
  dissent: "What a judge on the other side would say",
  caseFeedback: "Case feedback",
  worked: "What worked",
  fixes: "Fixes",
  nextRound: "For next round",
  scoresLine: "Content and strategy only. Style is your coach's.",
  content: "Content",
  strategy: "Strategy",
  page: (n: number, of: number) => `Page ${n} of ${of}`,
};

export type PdfRound = {
  motion?: unknown;
  info_slide?: unknown;
  prop_team?: unknown;
  opp_team?: unknown;
  approved_at?: unknown;
  final_call?: unknown;
  final_decision?: unknown;
  final_team_feedback?: unknown;
  settings?: unknown;
  // For the dissent. Without both, or when they differ, it is left out.
  ai_call?: unknown;
  final_dissent?: unknown;
};

export type PdfSpeech = {
  position?: unknown;
  speaker_name?: unknown;
  content?: unknown;
  strategy?: unknown;
  final_feedback?: unknown;
};

// ---------- reading the data safely ----------

function obj(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}
function str(x: unknown): string {
  return typeof x === "string" ? x : "";
}
function num(x: unknown): number | null {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string" && x.trim() !== "" && Number.isFinite(Number(x))) return Number(x);
  return null;
}
function has(text: string): boolean {
  return text.trim() !== "";
}

// jsPDF's built-in font knows only the Windows Latin set: English, accented
// letters, curly quotes and dashes. A run of anything else (for example Urdu
// script) would print as junk, so it becomes "[?]" instead.
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const SWAPS: Record<string, string> = {
  "‐": "-",
  "‑": "-",
  "‒": "-",
  "−": "-",
  "′": "'",
  "″": '"',
  "→": "->",
  "←": "<-",
  "✓": "",
  "✔": "",
  "✕": "x",
  "✗": "x",
};
function printable(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.includes(ch);
}
export function cleanText(raw: string): string {
  const s = raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(/[​-‏⁠﻿]/g, "");
  let out = "";
  let unknownRun = false;
  for (const ch of s) {
    const swapped = SWAPS[ch];
    if (ch === "\n" || printable(ch)) {
      out += ch;
      unknownRun = false;
    } else if (swapped !== undefined) {
      out += swapped;
      unknownRun = false;
    } else if (/\s/.test(ch)) {
      out += " ";
      unknownRun = false;
    } else if (!unknownRun) {
      out += "[?]";
      unknownRun = true;
    }
  }
  // Urdu words with spaces between them read as one "[?]", not one per word.
  return out.replace(/\[\?\](?:[ ]+\[\?\])+/g, "[?]");
}

function teamName(round: PdfRound, side: "prop" | "opp"): string {
  return str(side === "prop" ? round.prop_team : round.opp_team).trim();
}

// ---------- the file name ----------

function fileSafe(name: string, fallback: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return s || fallback;
}

// YYYY-MM-DD in Pakistan time. Falls back to today if approved_at is odd.
function karachiIsoDate(value: unknown): string {
  const d = typeof value === "string" ? new Date(value) : new Date(NaN);
  const when = Number.isNaN(d.getTime()) ? new Date() : d;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(when);
}

// Debrief-[prop]-vs-[opp]-[YYYY-MM-DD].pdf
export function pdfFileName(round: PdfRound): string {
  const prop = fileSafe(teamName(round, "prop"), "Prop");
  const opp = fileSafe(teamName(round, "opp"), "Opp");
  return `Debrief-${prop}-vs-${opp}-${karachiIsoDate(round.approved_at)}.pdf`;
}

// ---------- laying out the pages ----------

// A4 in points.
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 54;
const TOP = 64;
const BOTTOM = PAGE_H - 64; // nothing is written below this line
const TEXT_W = PAGE_W - MARGIN_X * 2;
const FIX_INDENT = 18;

const INK = 20;
const SOFT = 90;

// The room's colours, for use on white paper (DESIGN.md).
type RGB = [number, number, number];
const WALNUT: RGB = [42, 28, 19];
const BRASS: RGB = [176, 141, 76];
const TEAL: RGB = [31, 90, 80];
const PROP: RGB = [31, 63, 122];
const OPP: RGB = [166, 58, 36];
function sideColour(position: number): RGB {
  return position === 1 || position === 3 || position === 5 || position === 8 ? PROP : OPP;
}

type Style = { size: number; bold?: boolean; italic?: boolean; gray?: number; color?: RGB };

const BODY: Style = { size: 11 };
const LINE = 1.4; // line height, as a multiple of the font size

class Writer {
  doc: jsPDF;
  y = TOP;

  constructor() {
    this.doc = new jsPDF({ unit: "pt", format: "a4", compress: true });
  }

  private use(style: Style) {
    const variant = style.bold ? (style.italic ? "bolditalic" : "bold") : style.italic ? "italic" : "normal";
    this.doc.setFont("helvetica", variant);
    this.doc.setFontSize(style.size);
    if (style.color) this.doc.setTextColor(...style.color);
    else this.doc.setTextColor(style.gray ?? INK);
  }

  newPage() {
    this.doc.addPage();
    this.y = TOP;
  }

  // Start a new page if `height` more points won't fit above the bottom line.
  private room(height: number) {
    if (this.y + height > BOTTOM && this.y > TOP) this.newPage();
  }

  gap(points: number) {
    this.y += points;
  }

  // Wrapped lines of `text` at `width`, keeping the coach's line breaks.
  // An empty line between paragraphs becomes a small gap (""), not a line.
  private lines(text: string, width: number): string[] {
    const out: string[] = [];
    const paragraphs = cleanText(text).split("\n");
    paragraphs.forEach((p, i) => {
      if (p.trim() === "") {
        if (i > 0 && i < paragraphs.length - 1 && out[out.length - 1] !== "") out.push("");
        return;
      }
      // jsPDF measures widths a little short, so wrap 4 points early.
      for (const l of this.doc.splitTextToSize(p, width - 4) as string[]) out.push(l.trimEnd());
    });
    while (out[out.length - 1] === "") out.pop();
    while (out[0] === "") out.shift();
    return out;
  }

  // Writes wrapped text. `keepWith` reserves room for that many more points
  // after the first line (so a heading never sits alone at a page's foot).
  text(text: string, style: Style = BODY, opts: { x?: number; width?: number; keepWith?: number } = {}) {
    const x = opts.x ?? MARGIN_X;
    const width = opts.width ?? TEXT_W;
    this.use(style);
    const lh = style.size * LINE;
    const lines = this.lines(text, width);
    if (lines.length === 0) return;
    this.room(lh + (opts.keepWith ?? 0));
    for (const line of lines) {
      if (line === "") {
        this.y += lh * 0.5;
        continue;
      }
      this.room(lh);
      this.use(style); // a new page resets nothing, but keep it explicit
      // y is the top of the line; jsPDF draws on the baseline.
      this.doc.text(line, x, this.y + style.size);
      this.y += lh;
    }
  }

  heading(text: string, size: number, keepWith = BODY.size * LINE * 2, color?: RGB) {
    this.text(text, { size, bold: true, color }, { keepWith });
    this.gap(size * 0.25);
  }

  // A numbered list with a hanging indent.
  numbered(items: string[]) {
    items.forEach((item, i) => {
      this.use(BODY);
      const lh = BODY.size * LINE;
      const lines = this.lines(item, TEXT_W - FIX_INDENT);
      if (lines.length === 0) return;
      this.room(lh);
      this.doc.text(`${i + 1}.`, MARGIN_X, this.y + BODY.size);
      let first = true;
      for (const line of lines) {
        if (line === "") {
          this.y += lh * 0.5;
          continue;
        }
        if (!first) this.room(lh);
        this.use(BODY);
        this.doc.text(line, MARGIN_X + FIX_INDENT, this.y + BODY.size);
        this.y += lh;
        first = false;
      }
      this.gap(4);
    });
  }

  // A brass hairline across the page.
  rule() {
    this.room(12);
    this.doc.setDrawColor(...BRASS);
    this.doc.setLineWidth(0.75);
    this.doc.line(MARGIN_X, this.y + 4, PAGE_W - MARGIN_X, this.y + 4);
    this.y += 14;
  }

  footers() {
    const total = this.doc.getNumberOfPages();
    for (let n = 1; n <= total; n++) {
      this.doc.setPage(n);
      this.use({ size: 9, gray: SOFT });
      this.doc.text(W.page(n, total), PAGE_W / 2, PAGE_H - 32, { align: "center" });
    }
  }
}

// A labelled block: the label in bold, then the text. Left out when empty.
function block(w: Writer, label: string, text: string, after = 12, color?: RGB) {
  if (!has(text)) return;
  w.text(label, { size: 11, bold: true, color }, { keepWith: BODY.size * LINE });
  w.gap(2);
  w.text(text);
  w.gap(after);
}

export function buildDebriefPdf(
  round: PdfRound,
  speeches: PdfSpeech[],
): { blob: Blob; fileName: string } {
  const w = new Writer();
  const fileName = pdfFileName(round);
  const prop = teamName(round, "prop");
  const opp = teamName(round, "opp");

  w.doc.setProperties({
    title: cleanText(`${W.title}: ${prop || W.prop} vs ${opp || W.opp}`),
    creator: "Debrief",
  });

  // ----- Page 1: the decision -----
  w.text(W.title, { size: 26, bold: true, color: WALNUT });
  w.gap(2);
  w.rule();

  block(w, W.motion, str(round.motion));
  block(w, W.infoSlide, str(round.info_slide));

  // Each team in its colour, always after its label.
  if (has(prop)) w.text(`${W.prop}: ${prop}`, { ...BODY, bold: true, color: PROP });
  if (has(opp)) w.text(`${W.opp}: ${opp}`, { ...BODY, bold: true, color: OPP });
  if (has(prop) || has(opp)) w.gap(6);

  const approved = karachiDate(str(round.approved_at));
  if (has(approved)) {
    w.text(`${W.approved}: ${approved}`, { size: 11, gray: SOFT });
    w.gap(6);
  }

  const call = round.final_call === "prop" || round.final_call === "opp" ? round.final_call : null;
  const decision = str(round.final_decision);
  if (call || has(decision)) w.rule();
  if (call) {
    const winner = call === "prop" ? prop || W.prop : opp || W.opp;
    w.heading(W.decision(winner), 16);
    w.gap(4);
  }
  if (has(decision)) w.text(decision);

  // The dissent argues against the AI's call. After a changed call it would
  // argue for the new winner, so it is left out.
  const aiCall = round.ai_call === "prop" || round.ai_call === "opp" ? round.ai_call : null;
  const dissent = str(round.final_dissent);
  if (call && aiCall === call && has(dissent)) {
    w.gap(18);
    w.heading(W.dissent, 13, BODY.size * LINE * 2, TEAL);
    w.gap(2);
    w.text(dissent);
  }

  // ----- Page 2: case feedback -----
  const tf = obj(round.final_team_feedback);
  const propFb = str(tf.prop);
  const oppFb = str(tf.opp);
  if (has(propFb) || has(oppFb)) {
    w.newPage();
    w.heading(W.caseFeedback, 18);
    w.gap(6);
    block(w, prop ? `${W.prop}: ${prop}` : W.prop, propFb, 18, PROP);
    block(w, opp ? `${W.opp}: ${opp}` : W.opp, oppFb, 18, OPP);
  }

  // ----- One page per speaker -----
  const settings = obj(round.settings);
  const showScores = settings.scores_in_pdf === true || settings.scores_in_pdf === "true";
  const maxFixes = fixesPerSpeaker(round.settings);

  const byPosition = new Map<number, PdfSpeech>();
  for (const s of Array.isArray(speeches) ? speeches : []) {
    const p = num(obj(s).position);
    if (p !== null && Number.isInteger(p) && p >= 1 && p <= 8 && !byPosition.has(p)) {
      byPosition.set(p, s);
    }
  }

  for (let p = 1; p <= 8; p++) {
    const s = byPosition.get(p);
    if (!s) continue;
    const fb = obj(s.final_feedback);
    const worked = str(fb.worked);
    const fixes = (Array.isArray(fb.fixes) ? fb.fixes : [])
      .map(str)
      .filter(has)
      .slice(0, maxFixes);
    const next = str(fb.next_round);
    const content = showScores ? num(s.content) : null;
    const strategy = showScores ? num(s.strategy) : null;

    if (!has(worked) && fixes.length === 0 && !has(next) && content === null && strategy === null) {
      continue;
    }

    w.newPage();
    const name = str(s.speaker_name).trim();
    w.heading(
      name ? `${p} · ${codeFor(p)} · ${name}` : `${p} · ${codeFor(p)}`,
      18,
      BODY.size * LINE * 2,
      sideColour(p),
    );
    w.rule();

    if (content !== null || strategy !== null) {
      w.text(W.scoresLine, { size: 10, italic: true, gray: SOFT });
      const parts: string[] = [];
      if (content !== null) parts.push(`${W.content}: ${formatNumber(content)}`);
      if (strategy !== null) parts.push(`${W.strategy}: ${formatNumber(strategy)}`);
      w.text(parts.join("     "), { size: 12, bold: true });
      w.gap(14);
    }

    block(w, W.worked, worked, 14);
    if (fixes.length) {
      w.text(W.fixes, { size: 11, bold: true }, { keepWith: BODY.size * LINE });
      w.gap(2);
      w.numbered(fixes);
      w.gap(10);
    }
    block(w, W.nextRound, next, 14);
  }

  w.footers();
  return { blob: w.doc.output("blob"), fileName };
}
