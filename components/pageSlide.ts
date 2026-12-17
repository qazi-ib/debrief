// The sliding blackboard. When you tap a menu link, the next page's board
// slides in from the side that link sits on: from the right when it is
// further right in the menu than the page you are on, from the left when it
// is further left. The menu itself stays still.
//
// The menus tag their links with one of the two types below (Link's
// transitionTypes). Board.tsx turns a type into a slide; globals.css draws it
// ("The sliding blackboard"). Any other move (a button, the footer, a
// refresh, the browser's Back) carries no type, so the page simply changes.
// So does a browser that can't do view transitions, and anyone with reduced
// motion on.

export const FROM_RIGHT = "slide-from-right";
export const FROM_LEFT = "slide-from-left";

/** Board's ViewTransition classes: a typed move slides, anything else doesn't. */
export const SLIDE = {
  [FROM_RIGHT]: FROM_RIGHT,
  [FROM_LEFT]: FROM_LEFT,
  default: "none",
};

/**
 * The type for a tap on the menu link at `to`, while on the page whose link
 * is at `from` (-1 when the page isn't in the menu). No type when there is
 * no direction: the same page, or a page outside the menu.
 */
export function slideTypes(from: number, to: number): string[] | undefined {
  if (from < 0 || to < 0 || from === to) return undefined;
  return [to > from ? FROM_RIGHT : FROM_LEFT];
}
