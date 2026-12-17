"use client";

import { useState, type ReactNode } from "react";

// The verdict's own reveal. The motion itself is CSS (in desk.css and
// board.css), so it starts at first paint and runs only when scripting is on
// and the reader allows motion. A tap or a key press anywhere on it skips
// straight to the end. Without scripting, the verdict is simply there.
export default function VerdictReveal({ className, children }: { className: string; children: ReactNode }) {
  const [done, setDone] = useState(false);
  const skip = () => setDone(true);
  return (
    <div
      className={`${className} reveal`}
      data-done={done ? "" : undefined}
      onClick={skip}
      onKeyDown={skip}
      onAnimationEnd={(e) => {
        if ((e.target as HTMLElement).dataset.last !== undefined) setDone(true);
      }}
    >
      {children}
    </div>
  );
}
