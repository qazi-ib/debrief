// "Send on WhatsApp" on a speaker's card, after approval. It opens
// https://wa.me/?text=... with that speaker's feedback, so the coach picks
// who gets it in WhatsApp itself. No scores, ever (CLAUDE.md rule 7).

import type { Feedback } from "@/lib/feedback";

export const WHATSAPP_MAX = 1500;

// Cut `text` to at most `max` characters, ending at a full stop. With no full
// stop to end on, it ends at a space with "…".
export function cutAtFullStop(text: string, max = WHATSAPP_MAX): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  for (let i = head.length - 1; i > 0; i--) {
    // A full stop that ends a sentence: followed by a space, a line break or the end.
    if (head[i] === "." && (i + 1 >= text.length || /\s/.test(text[i + 1]))) {
      return head.slice(0, i + 1);
    }
  }
  const space = head.slice(0, max - 1).lastIndexOf(" ");
  return `${head.slice(0, space > 0 ? space : max - 1).trimEnd()}…`;
}

// The message: who it is for, the motion, then the feedback in the order the
// page shows it. Empty parts are left out.
export function whatsappText({
  tag,
  motion,
  feedback,
}: {
  tag: string; // "3 · P2 · Ayesha"
  motion: string | null | undefined;
  feedback: Feedback;
}): string {
  const parts: string[] = [`Feedback on your speech: ${tag}`];
  if (motion?.trim()) parts[0] += `\nMotion: ${motion.trim()}`;
  if (feedback.worked.trim()) parts.push(`What worked\n${feedback.worked.trim()}`);
  const fixes = feedback.fixes.map((f) => f.trim()).filter(Boolean);
  fixes.forEach((fix, i) => parts.push(`${fixes.length > 1 ? `Fix ${i + 1}` : "Fix"}\n${fix}`));
  if (feedback.next_round.trim()) parts.push(`For next round\n${feedback.next_round.trim()}`);
  return cutAtFullStop(parts.join("\n\n"));
}

export function whatsappLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
