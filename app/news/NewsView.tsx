"use client";

// The news tab. One call, supabase.rpc('news_page'), gives the topics of the
// week. They are ranked by mentions this week, biggest first. Each topic is
// a <details>, so it opens with a tap, Enter or Space, and its count is the
// hero: a big number and a bar as long as its share of the top topic, split
// into BBC and Al Jazeera. We show headlines and links only, never article
// text. Times are in Pakistan time. The stories arrive one by one and open
// and close softly (components/fold/SoftFolds.tsx).

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Menu from "@/components/Menu";
import PublicMenu from "@/components/PublicMenu";
import Board from "@/components/ui/Board";
import Loading from "@/components/ui/Loading";
import Warning from "@/components/ui/Warning";
import SoftFolds from "@/components/fold/SoftFolds";
import { karachiDate, karachiDateTime } from "@/lib/time";

type Headline = { title: string; url: string; source: string };
type Topic = {
  rank: number;
  topic: string;
  why: string;
  today: number;
  week: number;
  bbc: number;
  aljazeera: number;
  motions: string[];
  headlines: Headline[];
};
type News = {
  updatedAt: string | null;
  countingSince: string | null;
  counted: number;
  topics: Topic[];
};

// ----- Reading the answer. Never crash on an odd body. -----

function num(v: unknown): number {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}
function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}
function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
// Only real web addresses become links
function safeUrl(v: unknown): string {
  const s = text(v);
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

function readNews(data: unknown): News {
  const root = obj(Array.isArray(data) ? data[0] : data);
  const topics = list(root.topics)
    .map((raw): Topic => {
      const t = obj(raw);
      return {
        rank: num(t.rank),
        topic: text(t.topic),
        why: text(t.why),
        today: num(t.mentions_today),
        week: num(t.mentions_week),
        bbc: num(t.bbc),
        aljazeera: num(t.aljazeera),
        motions: list(t.motions)
          .map((m) => (typeof m === "string" ? m.trim() : text(obj(m).motion) || text(obj(m).text)))
          .filter(Boolean)
          .slice(0, 2),
        headlines: list(t.headlines)
          .map((h) => {
            const o = obj(h);
            return { title: text(o.title), url: safeUrl(o.url), source: text(o.source) };
          })
          .filter((h) => h.title && h.url),
      };
    })
    .filter((t) => t.topic)
    .sort((a, b) => b.week - a.week || (a.rank || 99) - (b.rank || 99));
  return {
    updatedAt: text(root.updated_at) || null,
    countingSince: text(root.counting_since) || null,
    counted: num(root.headlines_counted),
    topics,
  };
}

// Less than 7 days of headlines so far?
function isShortWindow(since: string | null): boolean {
  if (!since) return false;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(since)
    ? new Date(`${since}T00:00:00+05:00`)
    : new Date(since);
  if (Number.isNaN(d.getTime())) return false;
  return Date.now() - d.getTime() < 7 * 24 * 60 * 60 * 1000;
}

function sourceName(s: string): string {
  const k = s.toLowerCase().replace(/[^a-z]/g, "");
  if (k === "bbc") return "BBC";
  if (k === "aljazeera") return "Al Jazeera";
  return s;
}

// ----- The page -----

type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; news: News };

async function fetchNews(): Promise<State> {
  try {
    const { data, error } = await supabase.rpc("news_page");
    if (error) return { kind: "error" };
    return { kind: "ready", news: readNews(data) };
  } catch {
    return { kind: "error" };
  }
}

export default function NewsView() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  // Coaches see their own menu; visitors see the public one
  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => alive && setSignedIn(!!data.session))
      .catch(() => alive && setSignedIn(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    fetchNews().then((next) => alive && setState(next));
    return () => {
      alive = false;
    };
  }, []);

  function tryAgain() {
    setState({ kind: "loading" });
    fetchNews().then(setState);
  }

  return (
    <>
      {signedIn === true && <Menu />}
      {signedIn === false && <PublicMenu />}
      {signedIn === null && <div className="news-menu-gap" aria-hidden="true" />}
      <Board width="read">
        <div className="news">
          <h1 className="page-title">What the news is talking about</h1>
          {state.kind === "loading" && <NewsLoading />}
          {state.kind === "error" && (
            <div className="news-error">
              <Warning role="alert" title="We couldn't load the news.">
                <p>Check your connection and try again.</p>
              </Warning>
              <button type="button" className="btn btn-primary" onClick={tryAgain}>
                Try again
              </button>
            </div>
          )}
          {state.kind === "ready" && <NewsList news={state.news} onCheckAgain={tryAgain} />}
        </div>
      </Board>
    </>
  );
}

function NewsLoading() {
  return (
    <div className="news-loading">
      <div className="skeleton" aria-hidden="true">
        <div className="skeleton-line" style={{ width: "88%" }} />
        <div className="skeleton-line" style={{ width: "60%" }} />
      </div>
      <Loading label="Loading the news…" shape="blocks" count={4} />
    </div>
  );
}

function NewsList({ news, onCheckAgain }: { news: News; onCheckAgain: () => void }) {
  if (news.topics.length === 0) {
    return (
      <div className="empty news-empty">
        <p>The first list arrives at 6 am.</p>
        <button type="button" className="btn btn-primary" onClick={onCheckAgain}>
          Check again
        </button>
      </div>
    );
  }

  const top = news.topics[0].week || 1;
  const short = isShortWindow(news.countingSince);
  const updated = karachiDateTime(news.updatedAt);
  const counted = news.counted.toLocaleString("en-GB");

  return (
    <>
      <p className="news-source">
        {short && news.countingSince ? (
          <>
            Counted from <span className="news-num">{counted}</span> BBC and Al Jazeera headlines.
            Counting since {karachiDate(news.countingSince)}.
          </>
        ) : (
          <>
            Counted from <span className="news-num">{counted}</span> BBC and Al Jazeera headlines
            in the last 7 days.
          </>
        )}
        {updated && <> Updated {updated}.</>}
      </p>

      <SoftFolds className="news-fold" items=".news-topics > li">
        <ol className="news-topics">
          {news.topics.map((t, i) => (
            <li key={`${t.topic}-${i}`}>
              <TopicRow topic={t} place={i + 1} top={top} />
            </li>
          ))}
        </ol>

        <p className="news-foot">This is a starting point. Read the full stories, and read widely.</p>
      </SoftFolds>
    </>
  );
}

function TopicRow({ topic: t, place, top }: { topic: Topic; place: number; top: number }) {
  const share = Math.max(0.04, Math.min(1, t.week / top));
  const split = t.bbc + t.aljazeera;
  const bbcPart = split > 0 ? t.bbc / split : 1;
  const mentions = t.week === 1 ? "mention" : "mentions";

  return (
    <details className="disclose news-topic">
      <summary>
        <span className="news-row">
          <span className="news-count">
            <span className="news-big">{t.week}</span>
            <span className="news-count-word">
              {mentions}
              <br />
              this week
            </span>
          </span>
          <span className="news-name">
            <span className="sr-only">Number {place}: </span>
            {t.topic}
          </span>
          <span className="news-bar" aria-hidden="true">
            <span className="news-bar-fill" style={{ width: `${share * 100}%` }}>
              {split > 0 ? (
                <>
                  <span className="news-bar-bbc" style={{ flexGrow: bbcPart }} />
                  <span className="news-bar-aj" style={{ flexGrow: 1 - bbcPart }} />
                </>
              ) : (
                <span className="news-bar-bbc" style={{ flexGrow: 1 }} />
              )}
            </span>
          </span>
          <span className="news-key">
            <span className="news-key-item">
              <span className="news-swatch news-swatch-bbc" aria-hidden="true" />
              BBC <span className="news-num">{t.bbc}</span>
            </span>
            <span className="news-key-item">
              <span className="news-swatch news-swatch-aj" aria-hidden="true" />
              Al Jazeera <span className="news-num">{t.aljazeera}</span>
            </span>
            <span className="news-key-item news-today">
              <span className="news-num">{t.today}</span> today
            </span>
          </span>
        </span>
        <Chevron />
      </summary>

      <div className="news-open paper">
        {t.why && (
          <section>
            <h2 className="news-h">Why it&apos;s debatable</h2>
            <p>{t.why}</p>
          </section>
        )}

        {t.motions.length > 0 && (
          <section>
            <h2 className="news-h">Likely motions</h2>
            <ul className="news-motions">
              {t.motions.map((m, i) => (
                <li key={i}>
                  <span className="ai-tag">AI suggestion</span>
                  <p>{m}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {t.headlines.length > 0 && (
          <section>
            <h2 className="news-h">Headlines</h2>
            <ul className="news-heads">
              {t.headlines.map((h, i) => (
                <li key={`${h.url}-${i}`}>
                  <a href={h.url} target="_blank" rel="noopener noreferrer" className="link">
                    {h.title}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  {h.source && <span className="news-from"> {sourceName(h.source)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </details>
  );
}

function Chevron() {
  return (
    <svg
      className="disclose__mark"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M6 9.5l6 6 6-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
