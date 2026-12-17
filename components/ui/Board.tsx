import type { ReactNode } from "react";

// The blackboard every page works on: slate in a walnut frame with a brass
// hairline, and a chalk ledge under it. width picks how wide the things on
// it may run: "wide" (72rem), "read" (48rem) or "narrow" (34rem, forms).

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
    <Tag id={id} className="frame">
      <div className="board">
        <div className={WIDTH[width]}>{children}</div>
      </div>
      <div className="ledge" aria-hidden="true" />
    </Tag>
  );
}
