import type { ReactNode } from "react";

// The room's layout: Prop's side on the left, facing Opp's side on the right.
//
// versus: a chalk "v" between the two sides.
// stack: long things (two cases, two feedback boxes) stack on phones, Prop
//   first, below 48rem. Short things (speech tags) keep Prop left and Opp
//   right at every width: pass stack={false}.

export default function Stage({
  prop,
  opp,
  versus = false,
  stack = true,
  label,
  className = "",
}: {
  prop: ReactNode;
  opp: ReactNode;
  versus?: boolean;
  stack?: boolean;
  label?: string;
  className?: string;
}) {
  const classes = ["stage", versus ? "" : "stage-tight", stack ? "stage-stack" : "", className]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={classes} role={label ? "group" : undefined} aria-label={label}>
      <div className="stage-side">{prop}</div>
      {versus && (
        <p className="stage-v" aria-hidden="true">
          v
        </p>
      )}
      <div className="stage-side">{opp}</div>
    </div>
  );
}
