import type { Metadata } from "next";
import Link from "next/link";
import VerdictReveal from "../VerdictReveal";
import { COACH_MENU, SAMPLE, oppTags, propTags, tagText } from "../sample";
import "./board.css";

export const metadata: Metadata = {
  title: "Debrief: board style",
  description: "Debrief's board style: a sample round chalked on the blackboard, with papers pinned up for long reading.",
};

function WarnIcon() {
  return (
    <svg className="warn-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 3 2.5 20h19L12 3Z" />
      <path d="M12 10v4.5" strokeLinecap="round" />
      <circle cx="12" cy="17.2" r="0.6" fill="currentColor" />
    </svg>
  );
}

export default function BoardLook() {
  return (
    <div className="bd">
      <a className="skip" href="#main">
        Skip to the round
      </a>

      <header className="bd-top">
        <Link href="/" className="bd-mark hairline" aria-label="Debrief, home">
          Debrief
        </Link>
        <nav className="bd-nav" aria-label="Coach">
          <ul>
            {COACH_MENU.map((m) => (
              <li key={m.href}>
                <Link href={m.href} aria-current={m.current ? "page" : undefined}>
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <button type="button" className="bd-signout">
          Sign out
        </button>
      </header>

      {/* The blackboard, in its walnut frame */}
      <main id="main" className="bd-frame">
        <div className="bd-board">
          <section className="bd-head" aria-labelledby="bd-call">
            <p className="bd-motion">
              <span className="bd-sample">Sample</span>
              <span>{SAMPLE.motion}</span>
            </p>
            <VerdictReveal className="bd-verdict">
              <h1 id="bd-call" className="bd-call hairline rv-call">
                <span className="rv-w">Proposition</span> <span className="rv-w rv-w2">wins</span>
              </h1>
              <div className="bd-underline rv-line" aria-hidden="true" />
              <div className="bd-conf rv-conf" data-last>
                <span className="bd-conf__label">Confidence</span>
                <ul className="bd-conf__opts" aria-label={`Confidence: ${SAMPLE.confidence}`}>
                  {(["high", "medium", "low"] as const).map((c) => (
                    <li key={c} className={c === SAMPLE.confidence ? "is-on" : undefined} aria-hidden="true">
                      {c[0].toUpperCase() + c.slice(1)}
                    </li>
                  ))}
                </ul>
              </div>
            </VerdictReveal>
          </section>

          {/* Cork pin board: the speakers, Prop on the left, Opp on the right */}
          <section className="bd-cork" aria-labelledby="bd-speakers">
            <h2 id="bd-speakers" className="bd-cork__head">
              Speeches
            </h2>
            <div className="bd-seats">
              <ul className="bd-seats__side" aria-label={`Prop, ${SAMPLE.propTeam}`}>
                <li className="bd-seats__label bd-seats__label--prop">Prop, {SAMPLE.propTeam}</li>
                {propTags.map((t) => (
                  <li key={t.position} className="bd-card bd-card--prop">
                    {tagText(t)}
                  </li>
                ))}
              </ul>
              <ul className="bd-seats__side" aria-label={`Opp, ${SAMPLE.oppTeam}`}>
                <li className="bd-seats__label bd-seats__label--opp">Opp, {SAMPLE.oppTeam}</li>
                {oppTags.map((t) => (
                  <li key={t.position} className="bd-card bd-card--opp">
                    {tagText(t)}
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* The clash: two pinned papers facing each other */}
          <section className="bd-clash" aria-labelledby="bd-clash-title">
            <h2 id="bd-clash-title" className="bd-chalk-head">
              {SAMPLE.clash.title}
            </h2>
            <p className="bd-chalk-note">This clash decided the round. Prop took it, by a close margin.</p>
            <div className="bd-face">
              <article className="bd-paper bd-paper--prop" aria-label="Prop's case">
                <p className="bd-paper__who">
                  <span className="bd-chip bd-chip--prop">Prop</span>
                  {SAMPLE.propTeam}&rsquo;s case
                </p>
                <p>{SAMPLE.clash.propCase}</p>
              </article>
              <p className="bd-v" aria-hidden="true">
                v
              </p>
              <article className="bd-paper bd-paper--opp" aria-label="Opp's case">
                <p className="bd-paper__who">
                  <span className="bd-chip bd-chip--opp">Opp</span>
                  {SAMPLE.oppTeam}&rsquo;s case
                </p>
                <p>{SAMPLE.clash.oppCase}</p>
              </article>
            </div>
            <p className="bd-tip">
              <span className="bd-tip__label">Why it tipped</span> {SAMPLE.clash.tippingPoint}
            </p>
          </section>

          {/* Teal felt board with the feedback pinned up */}
          <section className="bd-felt" aria-labelledby="bd-fb">
            <article className="bd-paper bd-paper--read">
              <div className="bd-paper__title">
                <h2 id="bd-fb">Feedback</h2>
                <span className="bd-card bd-card--prop bd-card--inline">{tagText({ ...SAMPLE.feedbackFor, side: "prop" })}</span>
              </div>
              <p className="bd-read">{SAMPLE.feedback}</p>
            </article>
          </section>

          {/* The form, chalked on the slate */}
          <form className="bd-form" aria-labelledby="bd-form-title" noValidate>
            <h2 id="bd-form-title" className="bd-chalk-head">
              Your decision
            </h2>
            <label htmlFor="bd-decision" className="bd-label">
              Decision for the speakers
            </label>
            <textarea
              id="bd-decision"
              name="decision"
              className="bd-field"
              rows={4}
              aria-invalid="true"
              aria-describedby="bd-decision-err"
              defaultValue=""
            />
            <p id="bd-decision-err" className="bd-error" role="alert">
              <WarnIcon />
              <span>
                <strong>Can&rsquo;t approve yet.</strong> The decision text is empty. Write a decision to approve.
              </span>
            </p>
            <div className="bd-actions">
              <button type="button" className="bd-btn">
                Approve this round
              </button>
              <button type="button" className="bd-btn bd-btn--quiet">
                Change the call
              </button>
            </div>
          </form>
        </div>
        <div className="bd-ledge" aria-hidden="true" />
      </main>
    </div>
  );
}
