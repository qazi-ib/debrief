import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Debrief: design proposals",
  description: "Three design proposals for Debrief: the homepage first screen, the desk style and the board style.",
};

const PAGES = [
  { href: "/look/home", name: "Home", what: "The first screen of the homepage, on the photo of the room." },
  { href: "/look/desk", name: "Desk", what: "Working at the judge's desk: walnut, green leather, brass and white score sheets." },
  { href: "/look/board", name: "Board", what: "Working at the blackboard: slate, chalk lines and papers pinned up to read." },
];

export default function LookIndex() {
  return (
    <main className="lk-index">
      <div className="lk-index__inner">
        <h1 className="lk-index__mark hairline" aria-label="Debrief">
          Debrief
        </h1>
        <p className="lk-index__lede">Design proposals. Pick a style for the rest of the site; the homepage is already approved.</p>
        <ul className="lk-index__list">
          {PAGES.map((p) => (
            <li key={p.href}>
              <Link href={p.href} className="lk-index__link">
                <span className="lk-index__name">{p.name}</span>
                <span className="lk-index__what">{p.what}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
