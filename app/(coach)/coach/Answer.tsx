import type { ReactNode } from "react";

// Shows one chat message as plain text with a few marks:
// **bold** and *bold* are both shown bold, line breaks stay, web links are
// clickable, and a line in Urdu script runs right to left in Noto Nastaliq
// Urdu. Nothing is ever inserted as HTML.

const URDU = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
// A link, then **bold**, then *bold*.
const TOKEN = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|\*\*([^*\n]+?)\*\*|\*([^*\n]+?)\*/g;

function inline(line: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of line.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) out.push(line.slice(last, at));
    if (m[1]) {
      out.push(
        <a key={`${key}-${i++}`} href={m[1]} className="link" target="_blank" rel="noopener noreferrer">
          {m[1]}
        </a>,
      );
    } else {
      out.push(<strong key={`${key}-${i++}`}>{m[2] ?? m[3]}</strong>);
    }
    last = at + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export default function Answer({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  return (
    <>
      {lines.map((line, n) =>
        line.trim() === "" ? (
          <span key={n} className="chat-gap" aria-hidden="true" />
        ) : URDU.test(line) ? (
          <span key={n} className="chat-line urdu" dir="rtl" lang="ur">
            {inline(line, String(n))}
          </span>
        ) : (
          <span key={n} className="chat-line" dir="auto">
            {inline(line, String(n))}
          </span>
        ),
      )}
    </>
  );
}
