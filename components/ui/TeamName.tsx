import type { Side } from "@/lib/positions";

// A team, always with its side's label as well as its colour:
// a small "Prop" or "Opp" chip, then the team's name in the side's colour.
// The colour changes by itself on slate, paper and cork (globals.css).
// With no name, only the chip shows.

const LABEL: Record<Side, string> = { prop: "Prop", opp: "Opp" };

export default function TeamName({
  side,
  name,
  className = "",
}: {
  side: Side;
  name?: string | null;
  className?: string;
}) {
  const team = name?.trim() ?? "";
  return (
    <span className={`team side-${side} ${className}`}>
      <span className="team-side">{LABEL[side]}</span>
      {team && <span>{team}</span>}
    </span>
  );
}
