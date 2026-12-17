// Server routes only. Never import this into a page.
//
// Sends a POST to an n8n webhook with the coach's token, and passes n8n's
// answer straight back. If n8n doesn't answer within 20 seconds, or the call
// fails, it logs one failed ai_runs row as the coach and answers 504. If n8n
// answers 404 or any 5xx, it logs one failed row too, then passes the answer
// back unchanged.
//
// round_id is optional: /api/drill sends { drill_id } and no round. Its
// failed row then has no round_id (ai_runs has no drill column).

import { createClient } from "@supabase/supabase-js";

const TIMEOUT_MS = 20_000;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function badRequest(): Response {
  return json(400, { error: "bad_request" });
}

async function logFailure(
  authorization: string | null,
  roundId: string | null,
  reason: string,
  msTaken: number,
): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || !authorization) {
    console.error("Could not log the n8n failure: missing settings or token.");
    return;
  }
  // Never throws: if the row can't be written, the coach still gets an answer.
  try {
    // The public key plus the coach's own token: the row locks treat this as
    // the coach, and coach_id fills itself.
    const supabase = createClient(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("ai_runs").insert({
      ...(roundId ? { round_id: roundId } : {}),
      step: "website",
      service: "n8n",
      status: "failed",
      reason,
      ms_taken: msTaken,
    });
    if (error) console.error("Could not log the n8n failure:", error.message);
  } catch (err) {
    console.error(
      "Could not log the n8n failure:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// n8n answered, but with a failure it can't have logged itself: 404 (the
// webhook isn't switched on) or any 5xx. 401, 402, 403 and 409 are deliberate
// refusals that n8n logs on its own, so they are not logged here.
function isUnloggedFailure(status: number): boolean {
  return status === 404 || (status >= 500 && status <= 599);
}

export async function forwardToN8n(
  request: Request,
  webhookUrl: string | undefined,
  body: Record<string, unknown>,
): Promise<Response> {
  const roundId = typeof body.round_id === "string" && body.round_id ? body.round_id : null;

  if (!webhookUrl) {
    console.error("The n8n webhook address is not set in Vercel.");
    return json(500, { error: "server" });
  }

  const authorization = request.headers.get("authorization");
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (authorization) headers.authorization = authorization;

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let status: number;
  let text: string;
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
    status = res.status;
    text = await res.text();
  } catch (err) {
    const msTaken = Date.now() - started;
    const reason = controller.signal.aborted
      ? "n8n did not answer within 20 seconds"
      : err instanceof Error
        ? err.message
        : String(err);
    await logFailure(authorization, roundId, reason, msTaken);
    return json(504, { error: "no_answer" });
  } finally {
    clearTimeout(timer);
  }

  if (isUnloggedFailure(status)) {
    await logFailure(
      authorization,
      roundId,
      `n8n answered ${status}`,
      Date.now() - started,
    );
  }

  // A status with no body allowed.
  if (status === 204 || status === 205 || status === 304) {
    return new Response(null, { status });
  }

  // n8n's JSON goes back as it came. Anything that isn't JSON is wrapped so
  // the page can still read the status.
  const trimmed = text.trim();
  if (trimmed) {
    try {
      JSON.parse(trimmed);
      return new Response(trimmed, {
        status,
        headers: { "content-type": "application/json" },
      });
    } catch {
      return json(status, { message: trimmed });
    }
  }
  return json(status, {});
}
