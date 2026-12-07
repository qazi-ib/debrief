# Debrief website: read this first

Debrief is a SaaS for WSDC debate coaches. The coach fills in a ballot and uploads one audio file per speech. n8n transcribes and judges the round. The coach checks the draft, approves it and downloads a PDF.

You build the website only. PLAN.md holds the group's contract (section 3) and the website's job (section 5). PLAN.md wins over everything else, including your own defaults. If a task seems to need a table, column, status, view, function or webhook that PLAN.md does not name, stop and ask. Never invent one.

## Stack

- Next.js (App Router), TypeScript, Tailwind, npm. Hosted on Vercel's free plan.
- @supabase/supabase-js in the browser, for sign-in, reads and the few writes PLAN.md allows. supabase-js keeps the session in the browser. Do not use @supabase/ssr, auth cookies or middleware.
- Pages that need a signed-in coach wait for `supabase.auth.getSession()` to finish before sending anyone to /signin, so a page refresh never signs a coach out.
- No next/font/google and no font downloads. Use the system font stack. Your sandbox can't reach Google Fonts, so the build would fail.
- Your sandbox can't reach Supabase or n8n either. Don't try. Before every push, run `npm run build` and `npm run lint` and fix every error.

## Settings (in Vercel; never a value in the code)

- Browser: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Server routes only, never `NEXT_PUBLIC_`: `N8N_START_URL`, `N8N_DECISION_URL`.
- There is no other key. Never add or ask for a service key, an AssemblyAI key or a model key.

## Hard rules

1. The owner writes no code; you write all of it. After each task, explain what you built in 5 plain lines with no jargon. Then give a test the owner can run on the live address, on a phone, as a brand-new account.
2. The browser never calls n8n, AssemblyAI or a model. Only two server routes call n8n:
   - `/api/start` sends POST to `N8N_START_URL` with body `{ round_id, retry }`.
   - `/api/decision` sends POST to `N8N_DECISION_URL` with body `{ round_id, action, new_call?, style_gap_confirmed? }`.
   - The page sends the coach's Supabase access token to the route as `Authorization: Bearer <token>`. The route forwards that same header to n8n.
   - Both routes `export const maxDuration = 30` and abort the n8n call after 20 seconds.
   - On a timeout or network error, the route inserts one `ai_runs` row as the coach (a Supabase client made with the public key plus the coach's token): `round_id`, `step: 'website'`, `service: 'n8n'`, `status: 'failed'`, `reason` ("n8n did not answer within 20 seconds", or the network error), `ms_taken`. Then it answers 504 `{ "error": "no_answer" }`.
   - Otherwise the route passes n8n's status code and JSON body straight through.
3. Audio goes from the browser straight to Supabase Storage, never through a server route (Vercel refuses requests over 4.5 MB). Bucket `audio`, path `{coach_id}/{round_id}/{position}`: position 1 to 8, no file extension. `contentType` is the file's type, `upsert: false` (no replacing). Accept only files whose type starts with `audio/` and that are under 50 MB. Refuse anything else on the page, with the reason.
4. Write only what "Who can change what" in PLAN.md section 3 lets a coach change. Never send `coach_id`: the database fills it. Never write `status`, `status_at`, `counts_to_plan`, any `ai_` column, `final_call`, `style_gap_confirmed`, `approved_at`, `plan`, `plan_changed_at`, `is_owner`, `transcript`, `transcript_status`, `assemblyai_id` or `draft_feedback`. Upgrades use `supabase.rpc('upgrade_to_coach')`. The owner check uses `supabase.rpc('is_owner')`.
5. Phone first. Build every page for a 375 px wide screen, then check it on a laptop.
6. No style scores and no team totals anywhere, on a page or in the PDF. A team's figure is always called "content and strategy".
7. Every word a user reads is plain English. Use Umair's wording from WORDING.md once it exists. Until then, use the message list at the end of PLAN.md, and mark placeholder text with a `TODO: wording` comment.
8. Never show invented users, quotes or numbers. Sample content is labelled "Sample".
9. Dates the user sees are in Pakistan time (Asia/Karachi).

## Speech positions (the same everywhere)

1 P1 · 2 O1 · 3 P2 · 4 O2 · 5 P3 · 6 O3 · 7 OR (Opp reply) · 8 PR (Prop reply).
Prop is 1, 3, 5 and reply 8. Opp is 2, 4, 6 and reply 7.
Show a speech as "3 · P2 · Ayesha".

## Scores and the style gap

- Content is 24 to 32 and strategy 12 to 16, in steps of 0.5, for all 8 speeches, replies included.
- A team's content-and-strategy sum = content + strategy of its three substantives, plus half of its reply's content + strategy.
- The gap = the other team's sum minus the called team's sum. Below 0: Approve works as normal. From 0 up to but not including 28: show the warning and the tick "My style scores cover this"; Approve unlocks only when ticked. 28 or more: Approve stays locked. Any score or call change clears the tick. PLAN.md section 3, "Scores, and the style-gap check", has the exact wording.

## Answers from the two webhooks

Read the HTTP status first: 200 ok, 401 not signed in, 402 plan limit, 403 not your round, 409 not allowed now, 500 server, 504 no answer (from our own route). For 402, read `used`, `limit` and `resets_on` from the body if they are there. For 409, read the reason from `body.error` (or `body.code` or `body.reason` if `error` is missing): `wrong_status`, `style_gap_unconfirmed`, `style_gap_impossible` or `decision_missing`. If a field is missing, fall back to a general message. Never crash on an odd body.

## Round status, in order

draft, transcribing, judging, then ready or needs_review, then approved or rejected. Any step can go to failed. From failed: back to transcribing (Try again) or cancelled. ready, needs_review, approved, rejected, failed and cancelled can go to deleted. n8n changes every status; the website only reads it.
