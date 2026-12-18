import { ViewTransition, type ReactNode } from "react";
import { SLIDE } from "@/components/pageSlide";

// The page itself, edge to edge over the page's photo (components/Backdrop):
// no frame, no board, no ledge. The name stays from when it was a framed
// blackboard. width picks how wide the things on it may run: "wide" (72rem),
// "read" (48rem) or "narrow" (34rem, forms).
//
// The ViewTransition lets the board slide in when a menu link is tapped (see
// components/pageSlide.ts). On visitor pages the board comes and goes with
// the page (enter, exit); on coach pages it stays in the layout and its
// contents change (update). All three slide the same way, and only on a
// menu tap.

const WIDTH = { wide: "page-wide", read: "page-read", narrow: "page-narrow" };

export default function Board({
  children,
  width = "wide",
  as: Tag = "main",
  id = "main",
}: {
  children: ReactNode;
  width?: keyof typeof WIDTH;
  as?: "main" | "div";
  id?: string;
}) {
  return (
    <ViewTransition enter={SLIDE} exit={SLIDE} update={SLIDE} default="none">
      <Tag id={id} className="page">
        <div className={WIDTH[width]}>{children}</div>
      </Tag>
    </ViewTransition>
  );
}
