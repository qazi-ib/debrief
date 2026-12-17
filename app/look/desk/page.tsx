import type { Metadata } from "next";
import Link from "next/link";
import VerdictReveal from "../VerdictReveal";
import { COACH_MENU, SAMPLE, oppTags, propTags, tagText } from "../sample";
import "./desk.css";

export const metadata: Metadata = {
  title: "Debrief: desk style",
  description: "Debrief's desk style: a sample round on white score sheets laid on the judge's desk.",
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

const CONFIDENCE = ["high", "medium", "low"] as const;

export default function DeskLook() {
  return (
    <div className="dk">
      <a className="skip" href="#main">
        Skip to the round
      </a>

      <header className="dk-bar">
        <div className="dk-bar__in">
          <Link href="/" className="dk-mark hairline" aria-label="Debrief, home">
            Debrief
          </Link>
          <nav className="dk-nav" aria-label="Coach">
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
          <button type="button" className="dk-signout">
            Sign out
          </button>
        </div>
      </header>

      <main id="main" className="dk-main">
        {/* Left: the green leather pad with the round's details */}
        <aside className="dk-pad" aria-labelledby="dk-motion">
          <p className="dk-sample">Sample</p>
          <h1 id="dk-motion" className="dk-motion">
            {SAMPLE.motion}
          </h1>
          <dl className="dk-teams">
            <div className="dk-teams__row dk-teams__row--prop">
              <dt>Prop</dt>
              <dd>{SAMPLE.propTeam}</dd>
            </div>
            <div className="dk-teams__row dk-teams__row--opp">
              <dt>Opp</dt>
              <dd>{SAMPLE.oppTeam}</dd>
            </div>
          </dl>

          <h2 className="dk-pad__head">Speeches</h2>
          <div className="dk-tags">
            <ul className="dk-tags__col dk-tags__col--prop" aria-label="Prop speeches">
              <li className="dk-tags__label">Prop</li>
              {propTags.map((t) => (
                <li key={t.position} className="dk-tag dk-tag--prop">
                  {tagText(t)}
                </li>
              ))}
            </ul>
            <ul className="dk-tags__col dk-tags__col--opp" aria-label="Opp speeches">
              <li className="dk-tags__label">Opp</li>
              {oppTags.map((t) => (
                <li key={t.position} className="dk-tag dk-tag--opp">
                  {tagText(t)}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Right: the score sheets */}
        <div className="dk-sheets">
          <section className="dk-sheet" aria-labelledby="dk-call">
            <VerdictReveal className="dk-verdict">
              <div className="dk-sheet__top">
                <span>Draft decision</span>
                <span className="dk-sample dk-sample--paper">Sample</span>
              </div>
              <div className="dk-rule rv-rule" aria-hidden="true" />
              <h2 id="dk-call" className="dk-call rv-call">
                Proposition wins
              </h2>
              <div className="dk-conf rv-conf">
                <span className="dk-conf__label">Confidence</span>
                <ul className="dk-conf__opts" aria-label="Confidence: medium">
                  {CONFIDENCE.map((c) => (
                    <li key={c} className={c === SAMPLE.confidence ? "is-on" : undefined} aria-hidden="true">
                      {c[0].toUpperCase() + c.slice(1)}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="dk-clash rv-clash" data-last>
                <h3 className="dk-clash__head">{SAMPLE.clash.title}</h3>
                <p className="dk-clash__note">This clash decided the round.</p>
                <div className="dk-clash__cases">
                  <div className="dk-case dk-case--prop">
                    <p className="dk-case__who">
                      <span className="dk-chip dk-chip--prop">Prop</span> {SAMPLE.propTeam}&rsquo;s case
                    </p>
                    <p>{SAMPLE.clash.propCase}</p>
                  </div>
                  <div className="dk-case dk-case--opp">
                    <p className="dk-case__who">
                      <span className="dk-chip dk-chip--opp">Opp</span> {SAMPLE.oppTeam}&rsquo;s case
                    </p>
                    <p>{SAMPLE.clash.oppCase}</p>
                  </div>
                </div>
                <p className="dk-clash__won">
                  <strong>Prop took this clash, by a close margin.</strong> {SAMPLE.clash.tippingPoint}
                </p>
              </div>
            </VerdictReveal>
          </section>

          <section className="dk-sheet dk-sheet--read" aria-labelledby="dk-fb">
            <div className="dk-fb-head">
              <h2 id="dk-fb">Feedback</h2>
              <span className="dk-tag dk-tag--prop">{tagText({ ...SAMPLE.feedbackFor, side: "prop" })}</span>
            </div>
            <p className="dk-read">{SAMPLE.feedback}</p>
          </section>

          <form className="dk-sheet dk-form" aria-labelledby="dk-form-title" noValidate>
            <h2 id="dk-form-title" className="dk-sheet__title">
              Your decision
            </h2>
            <label htmlFor="dk-decision" className="dk-label">
              Decision for the speakers
            </label>
            <textarea
              id="dk-decision"
              name="decision"
              className="dk-field"
              rows={4}
              aria-invalid="true"
              aria-describedby="dk-decision-err"
              defaultValue=""
            />
            <p id="dk-decision-err" className="dk-error" role="alert">
              <WarnIcon />
              <span>
                <strong>Can&rsquo;t approve yet.</strong> The decision text is empty. Write a decision to approve.
              </span>
            </p>
            <div className="dk-actions">
              <button type="button" className="dk-btn">
                Approve this round
              </button>
              <button type="button" className="dk-btn dk-btn--quiet">
                Change the call
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
