import { ViewTransition, type ReactNode } from "react";
import { SLIDE } from "@/components/pageSlide";

// The blackboard every page works on: slate in a walnut frame with a brass
// hairline, and a chalk ledge under it. width picks how wide the things on
// it may run: "wide" (72rem), "read" (48rem) or "narrow" (34rem, forms).
//
// The ViewTransition lets the board slide in when a menu link is tapped (see
// components/pageSlide.ts). On visitor pages the board comes and goes with
// the page (enter, exit); on coach pages it stays in the layout and its
// contents change (update). All three slide the same way, and only on a
// menu tap.

const WIDTH = { wide: "board-inner", read: "board-read", narrow: "board-narrow" };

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
      <Tag id={id} className="frame">
        <div className="board">
          <div className={WIDTH[width]}>{children}</div>
        </div>
        <div className="ledge" aria-hidden="true" />
      </Tag>
    </ViewTransition>
  );
}
