// The two switches the homepage reads, in one place so the CSS and the script
// agree. The CSS repeats them by hand: app/home.css and components/Room/Room.css.

// Phones and any tall, narrow screen: the tall photo and the cropped frames.
// The same line as the first screen (components/Room).
export const TALL_QUERY = "(max-aspect-ratio: 9/10)";

// The moving page: tall scenes that hold a picture while its moment plays.
// Off with reduced motion, and on screens too short to hold a scene (a phone on
// its side), where the page is one still picture per stop instead.
export const MOTION_QUERY = "(prefers-reduced-motion: no-preference) and (min-height: 30rem)";

// Set in sessionStorage once the opening has played, so it plays once a visit.
export const OPENED_KEY = "lk-opened";
