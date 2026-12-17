import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Debrief: the look",
  description: "Three design proposals for Debrief: the homepage first screen, the desk style and the board style.",
};

const PAGES = [
  { href: "/look/home", name: "Home", what: "The first screen of the homepage, on the photo of the room." },
  { href: "/look/board", name: "Board", what: "Every other page: slate, chalk lines and papers pinned up to read. Chosen." },
  { href: "/look/desk", name: "Desk", what: "The other proposal, kept for reference. Not chosen." },
];

export default function LookIndex() {
  return (
    <main className="lk-index">
      <div className="lk-index__inner">
        <h1 className="lk-index__mark hairline" aria-label="Debrief">
          Debrief
        </h1>
        <p className="lk-index__lede">The approved look: Home for the homepage, Board for every other page. DESIGN.md holds the rules.</p>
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
