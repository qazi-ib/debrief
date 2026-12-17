import Room from "@/components/Room/Room";
import Board from "@/components/ui/Board";
import SignedInRedirect from "./SignedInRedirect";
import "./home.css";

// The homepage: /. The first screen is the approved room (components/Room),
// whose button goes to /signup for now. Below it, on the blackboard, the
// page's own lines, word for word from WORDING.md. Plans and prices match
// /pricing. No made-up users, quotes or counts.

const STEPS = [
  "Upload one recording for each of the 8 speeches.",
  "Debrief drafts the call, the clashes, content and strategy scores, and feedback for each speaker.",
  "Nothing is final until you approve it. Then download the PDF for your speakers.",
];

export default function Home() {
  return (
    <>
      <SignedInRedirect />
      <Room />

      <Board as="main">
        <div className="home-board">
          <ol className="home-steps" aria-label="How Debrief works">
            {STEPS.map((line, i) => (
              <li key={i} className="home-step">
                <span className="home-num hairline" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{line}</p>
              </li>
            ))}
          </ol>

          <section className="home-plans" aria-label="Plans">
            <div className="cork">
              <div className="home-cards">
                <div className="card">
                  <h2 className="home-plan">
                    <span>Free</span>
                    <span className="home-price">Rs 0</span>
                  </h2>
                  <p>2 rounds a month. No card needed.</p>
                </div>
                <div className="card">
                  <h2 className="home-plan">
                    <span>Coach</span>
                    <span className="home-price">Rs 3,500 a month</span>
                  </h2>
                  <p>12 rounds a month. Rs 3,500 a month.</p>
                </div>
              </div>
            </div>
            <p className="home-note">
              Rounds come back on the 1st of each month. Upgrade is in test mode for now, so no
              payment is taken.
            </p>
            <p className="hint">Debrief scores content and strategy only. You add style on your own ballot.</p>
          </section>
        </div>
      </Board>
    </>
  );
}
