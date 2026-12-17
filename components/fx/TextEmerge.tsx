// Text Emerge, from Originkit (the "Inkdrop Spread" preset), rewritten for
// Debrief. Kept from the original: each word is its own box and they appear
// spreading out from the middle, with gsap. Changed: it plays when its stop
// arrives (the homepage calls emerge() from a scroll trigger), not on page
// load; words start at 92% size, not 0, with a slow fade and no live blur; our
// fonts and colours come from the class the page gives it.
//
// The words stay real text in one heading, so screen readers read the line
// as written, and with scripting off it is simply there. The soft dark shade
// behind the words (.emerge__shade) comes and goes with them.

import { createElement, Fragment } from "react";
import { gsap } from "gsap";

type Tag = "h2" | "h3" | "p";

export default function TextEmerge({
  text,
  as = "h2",
  id,
  className = "",
}: {
  text: string;
  as?: Tag;
  id?: string;
  className?: string;
}) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return createElement(
    as,
    { id, className: `emerge ${className}` },
    <span className="emerge__shade" aria-hidden="true" />,
    words.map((word, i) => (
      <Fragment key={`${word}-${i}`}>
        <span className="emerge__word">{word}</span>
        {i < words.length - 1 ? " " : null}
      </Fragment>
    )),
  );
}

// A paused timeline that brings the line's words in. Play it when the stop
// arrives; reverse it when the reader scrolls back above it.
export function emerge(el: Element, from: "center" | "start" = "center") {
  const words = el.querySelectorAll(".emerge__word");
  const shade = el.querySelector(".emerge__shade");
  const tl = gsap.timeline({ paused: true });
  if (shade) tl.fromTo(shade, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power1.out" }, 0);
  return tl.fromTo(
      words,
      { opacity: 0, scale: 0.92 },
      {
        opacity: 1,
        scale: 1,
        duration: 1.1,
        ease: "power2.out",
        stagger: { each: 0.09, from },
      },
      0,
    );
}
