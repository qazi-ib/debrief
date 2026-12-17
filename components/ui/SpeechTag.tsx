import { sideOf, speechName } from "@/lib/positions";

// A speech, shown as "3 · P2 · Ayesha" on a white index card with its side's
// colour (Prop blue, Opp red). The dots stay: CLAUDE.md fixes this format.
//
// pinned: a brass pin and a slight tilt, for tags pinned up on the board.
// inline: a small flat tag, for a line of text or on paper.

export default function SpeechTag({
  position,
  name,
  pinned = false,
  inline = false,
  className = "",
}: {
  position: number;
  name?: string | null;
  pinned?: boolean;
  inline?: boolean;
  className?: string;
}) {
  const side = sideOf(position);
  const text = speechName(position, name?.trim() ?? "").replace(/ · $/, "");
  const tilt = pinned ? (position % 2 === 1 ? "tag-pin tag-tilt-l" : "tag-pin tag-tilt-r") : "";
  return (
    <span className={`tag side-${side} ${tilt} ${inline ? "tag-inline" : ""} ${className}`}>
      {text}
    </span>
  );
}
