// POST /api/coach: sends a coach's chat question, or a voice question's
// recording, to n8n (N8N_COACH_URL). Body: { question, history } or
// { audio_path }. n8n answers { answer }, { heard } or { error } with a
// status code, and this route passes it back unchanged. The page sends the
// coach's token as Authorization: Bearer, and this route forwards it.
//
// The webhook is debrief-coach. TODO: Qazi to add it and N8N_COACH_URL to
// PLAN.md. This uses lib/n8n.ts as it is, which gives n8n 20 seconds, so
// maxDuration stays at 30 like the other routes (and voice questions are
// capped at 30 seconds on the page).

import { badRequest, forwardToN8n } from "@/lib/n8n";

export const maxDuration = 30;

const MAX_QUESTION = 1000;
// 6 lines of at most 500 characters, plus "Assistant: " and line breaks.
const MAX_HISTORY = 6 * 520;
// {user id}/chat/{random id}
const AUDIO_PATH = /^[0-9a-f-]{36}\/chat\/[0-9a-f-]{36}$/i;

function tooLong(): Response {
  return new Response(JSON.stringify({ error: "too_long" }), {
    status: 400,
    headers: { "content-type": "application/json" },
  });
}

export async function POST(request: Request): Promise<Response> {
  if (!request.headers.get("authorization")) {
    return new Response(JSON.stringify({ error: "not_signed_in" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return badRequest();
  }
  const { question, history, audio_path } = (input ?? {}) as Record<string, unknown>;

  if (audio_path !== undefined) {
    if (question !== undefined || history !== undefined) return badRequest();
    if (typeof audio_path !== "string" || !AUDIO_PATH.test(audio_path)) return badRequest();
    return forwardToN8n(request, process.env.N8N_COACH_URL, { audio_path });
  }

  if (typeof question !== "string" || !question.trim()) return badRequest();
  if (question.length > MAX_QUESTION) return tooLong();
  if (history !== undefined && typeof history !== "string") return badRequest();
  if (typeof history === "string" && history.length > MAX_HISTORY) return tooLong();

  return forwardToN8n(request, process.env.N8N_COACH_URL, {
    question: question.trim(),
    history: history ?? "",
  });
}
