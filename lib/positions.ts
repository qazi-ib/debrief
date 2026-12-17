// Speech positions, in WSDC speaking order. The number means the same thing
// everywhere: tables, file names and the judge's output.

export type Position = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const POSITIONS: { position: Position; code: string; label: string }[] = [
  { position: 1, code: "P1", label: "1 · P1 (Prop first)" },
  { position: 2, code: "O1", label: "2 · O1 (Opp first)" },
  { position: 3, code: "P2", label: "3 · P2" },
  { position: 4, code: "O2", label: "4 · O2" },
  { position: 5, code: "P3", label: "5 · P3" },
  { position: 6, code: "O3", label: "6 · O3" },
  { position: 7, code: "OR", label: "7 · OR (Opp reply)" },
  { position: 8, code: "PR", label: "8 · PR (Prop reply)" },
];

export function codeFor(position: number): string {
  return POSITIONS.find((p) => p.position === position)?.code ?? "?";
}

// "3 · P2 · Ayesha"
export function speechName(position: number, speakerName: string): string {
  return `${position} · ${codeFor(position)} · ${speakerName}`;
}

export type Side = "prop" | "opp";

// Prop speaks 1, 3, 5 and the Prop reply (8). Opp speaks 2, 4, 6 and the Opp reply (7).
export function sideOf(position: number): Side {
  return position === 1 || position === 3 || position === 5 || position === 8 ? "prop" : "opp";
}
