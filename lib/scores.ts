// Content and strategy scores, the team sums and the style gap.
// PLAN.md section 3, "Scores, and the style-gap check".
// No style and no totals: a team's figure is always "content and strategy".

export type ScoreKind = "content" | "strategy";

const RANGE: Record<ScoreKind, { min: number; max: number }> = {
  content: { min: 24, max: 32 },
  strategy: { min: 12, max: 16 },
};

// Style can move a team at most 28 points (8 on each of three substantives,
// 4 on the reply), so a gap of 28 or more can't be covered.
export const IMPOSSIBLE_GAP = 28;

// The reason a typed score is refused, or "" when it is on the scale.
export function scoreError(kind: ScoreKind, typed: string): string {
  const text = typed.trim();
  // TODO: wording (empty box and not a number: not in WORDING.md)
  if (text === "") return `Type a ${kind} score.`;
  const value = Number(text);
  if (!Number.isFinite(value)) return "Type a number, like 28.5.";
  const { min, max } = RANGE[kind];
  if (value > max) return `${max} is the highest ${kind} score.`;
  if (value < min) return `${min} is the lowest ${kind} score.`;
  if (!Number.isInteger(value * 2)) return "Scores go up in steps of 0.5, such as 27 or 27.5.";
  return "";
}

// The typed score as a number, or null when it is refused.
export function parseScore(kind: ScoreKind, typed: string): number | null {
  return scoreError(kind, typed) ? null : Number(typed.trim());
}

// A stored score as the box first shows it.
export function scoreText(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? formatNumber(value) : "";
}

// 2.25, 3.5, 4: no trailing zeros.
export function formatNumber(value: number): string {
  return String(Number(value.toFixed(2)));
}

export type ScoredSpeech = { position: number; content: number; strategy: number };

// Prop = speeches 1, 3, 5 + half of 8. Opp = 2, 4, 6 + half of 7.
export function teamSums(speeches: ScoredSpeech[]): { prop: number; opp: number } {
  const cs = (position: number) => {
    const s = speeches.find((x) => x.position === position);
    return s ? s.content + s.strategy : 0;
  };
  return {
    prop: cs(1) + cs(3) + cs(5) + cs(8) / 2,
    opp: cs(2) + cs(4) + cs(6) + cs(7) / 2,
  };
}

// The other team's sum minus the called team's sum.
export function styleGap(sums: { prop: number; opp: number }, called: "prop" | "opp"): number {
  return called === "prop" ? sums.opp - sums.prop : sums.prop - sums.opp;
}
