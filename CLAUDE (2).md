# Debrief website: read this first

Debrief is a SaaS for World Schools (WSDC) debate coaches. The coach fills in a ballot and uploads one recording of the whole debate. n8n writes it out, finds the 8 speeches and, once the coach has checked the cuts, an AI judges the round. The coach edits the draft, approves it and downloads a PDF. There is also a news tab, a drills tab, a WhatsApp coach and one judged debate anyone can open.

You build the website only. PLAN.md holds the group's contract. PLAN.md wins over everything else, including your own defaults. If a task seems to need a table, column, status, function or webhook that PLAN.md doesn't name, stop and ask. Never invent one.

## Stack

- Next.js (App Router), TypeScript, Tailwind, npm. Hosted on Vercel's free plan.
- @supabase/supabase-js in the browser, for sign-in, reads and the few writes allowed below. It keeps the session in the browser. Do not use @supabase/ssr, auth cookies or middleware.
- Pages that need a signed-in coach wait for `supabase.auth.getSession()` before sending anyone to /signin, so a refresh never signs a coach out. Open to visitors: /, /pricing, /privacy, /news, /sample, /signin, /signup.
- Fonts come from npm (@fontsource packages) and are served by us. No next/font/google: your sandbox can't reach Google Fonts, so the build would fail.
- Your sandbox can't reach Supabase or n8n either. Don't try. Before every push, run `npm run build` and `npm run lint` and fix every error.
- The ffmpeg files in public/ffmpeg are copied from node_modules by a prebuild script and stay out of git.

## Settings (in Vercel; never a value in the code)

- Browser: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_WHATSAPP_NUMBER`.
- Server routes only, never `NEXT_PUBLIC_`: `N8N_START_URL`, `N8N_DECISION_URL`, `N8N_CUTS_URL`, `N8N_DRILL_URL`.
- There is no other key. Never add or ask for a service key, an AssemblyAI key or a model key.

## Who owns which files

- Michelle: `app/(coach)/rounds/[id]/review/`, `app/(coach)/rounds/[id]/RoundView.tsx`, `lib/pdf.ts`, `lib/findQuote.ts`, once the base look is merged.
- Wania: `app/news/`, `app/(coach)/drills/`, `app/api/drill/`.
- Qazi: everything else, including the upload page, the cuts page, `components/`, `globals.css`, the menu, the rest of `lib/` and these two files.
- Change only the files your task names. If you need a change outside them, say so and stop.

## Hard rules

1. The owner writes no code; you write all of it. After each task, explain what you built in 5 plain lines with no jargon. Then give a test that can be run on the live address, on a phone, as a brand-new account.
2. The browser never calls n8n, AssemblyAI or a model. Four server routes call n8n, all through lib/n8n.ts:
   - `/api/start` `{ round_id, retry }`, `/api/decision` `{ round_id, action, new_call?, style_gap_confirmed? }`, `/api/cuts` `{ round_id, cuts }`, `/api/drill` `{ drill_id }`.
   - Each forwards the coach's Supabase token as `Authorization: Bearer`, sets `maxDuration = 30`, and gives up after 20 seconds.
   - On a timeout or network error the route adds one failed `ai_runs` row as the coach (step `website`, service `n8n`) and answers 504 `{ "error": "no_answer" }`. Otherwise n8n's status and JSON pass straight through.
3. Recordings go from the browser straight to Supabase Storage, never through a server route. Private bucket `audio`: `{user id}/{round id}/full` for one recording, `{user id}/{round id}/1` to `/8` for the old way, `{user id}/drills/{drill id}` for drills. Audio only, under 50 MB, `upsert: false`. A bigger file, or a video, is shrunk in the browser first.
4. A coach may write only these:
   - rounds, when adding: motion, info_slide, prop_team, opp_team, consent_given, consent_at, settings, upload_mode.
   - rounds, while ready or needs_review: final_decision, final_team_feedback, final_dissent.
   - speeches, when adding: round_id, position, speaker_name. While ready or needs_review: content, strategy, final_feedback.
   - drills, when adding: kind, motion_id, motion, side, argument, prep_seconds.
   Never send `coach_id`: the database fills it. Everything else is written by n8n.
5. Database functions the website may call with `supabase.rpc`: `upgrade_to_coach`, `is_owner`, `make_whatsapp_code`, `unlink_whatsapp`, `drills_left`, `news_page`, `get_sample_round`.
6. Phone first. Build every page for a 375 px wide screen, then check it on a laptop.
7. No style scores and no team totals anywhere, on a page or in the PDF. A team's figure is always called "content and strategy".
8. Plain English everywhere. Use WORDING.md where it has a line. Where a new feature makes a line in it untrue (for example "one recording for each of the 8 speeches"), write a new line in the same voice.
9. Never show invented users, quotes or numbers. The open debate is labelled "Sample". AI-suggested motions are labelled "AI suggestion".
10. The dissent is what a judge on the other side would say. Never present it as a real judge or a vote.
11. Dates are in Pakistan time (Asia/Karachi).
12. The 8-file way must keep working.

## The look

**Qazi picks the design: the references, fonts, colours, layout and effects.** Once he approves it, it lives in `DESIGN.md`, and DESIGN.md decides how everything looks.

- If DESIGN.md doesn't exist yet and your task is the design, ask him for his choices. Never invent them.
- If DESIGN.md doesn't exist yet and your task is something else, use the site's existing classes and don't start a new look.
- The site is judged on creativity, so be bold. Gradients, glass, 3D, scroll scenes and big motion are all allowed if he wants them. Offer the ambitious version, not only the safe one.

These hold whatever the design is:

- Prop and Opp are always easy to tell apart, by a label as well as colour. Each team keeps the same colour on every page, and that colour is used for nothing else. Warnings use words and an icon as well as colour.
- Text is easy to read: strong contrast, body text at least 16 px, long reading (decision, feedback, dissent) at most about 65 characters a line. Figures in columns are tabular.
- Fonts come from npm, as above. If a chosen font isn't there, ask Qazi for the file. Urdu text: Noto Nastaliq Urdu, right to left, with generous line height.
- The verdict gets its own reveal, once per round, and a tap skips it.
- Motion stays smooth on a mid-range phone and never blocks someone from using the page. With prefers-reduced-motion, use a plain fade or a still picture.
- Buttons say what they do: "Judge this debate", not "Submit".
- Every page has a designed empty, loading and error state.

## Design tools

These live in `.claude/skills/`. Use one only when the task asks for it. They change how a page looks and moves, never what it does.

- Hallmark (`/hallmark`): plans and builds the look.
- genjutsu (`/cast`): movement, small or big. Its modules are in `.claude/skills/cast/_jutsu`.
- Impeccable (`/impeccable`): scores a page and fixes weak spots.
- Playwright CLI (`npx playwright-cli`): clicks through pages to test them. Its settings are in `.playwright/cli.config.json`.

This file and DESIGN.md beat a tool's own rules. For example, Hallmark bans labels joined with dots, but our speech tag stays "3 · P2 · Ayesha". Never cut a fact, a warning, a price or a privacy line to meet a tool's word limit.
Keep the `@source not` lines in globals.css and the `.claude/**` line in eslint.config.mjs. Without them the tools' own files leak into our CSS and lint.

## References and ready-made components

The owner may give you screenshots of other sites (for example from Supahero) and component code or prompts (for example from 21st.dev or Originkit). Use them like this:

- A screenshot is a reference. Take the one thing the owner says they like about it (the layout, the rhythm, the motion). Don't copy another site's page, logo, pictures or words.
- Component code may go in, under `components/fx/`, after you change it: our colours, our fonts, our buttons, our words. It must look as if it was always part of Debrief. Write where it came from in a comment at the top.
- Delete everything fake that comes with a component: customer logos, quotes, user counts, star ratings, photos of made-up customers. We never show invented users or numbers. Real photographs are fine when we're allowed to use them.
- Extra npm packages are fine when a component really needs one (`motion` is fine). Don't bring in a second UI kit, a second icon set or a theme file that overrides globals.css.
- Heavy effects (moving backgrounds, shaders, 3D) can go on any page Qazi wants. Each one must stay smooth on a mid-range phone, load after the text, and become a still picture with prefers-reduced-motion. If a page gets slow, say so and suggest which effect to drop.
- Ready-made components change how a page looks, never what it does. Every rule above still holds.
- If a reference clashes with DESIGN.md, say so in one line and ask which one wins. If the owner picks the reference, update DESIGN.md in the same PR, so every later session follows it.

## Speech positions (the same everywhere)

1 P1 · 2 O1 · 3 P2 · 4 O2 · 5 P3 · 6 O3 · 7 OR (Opp reply) · 8 PR (Prop reply).
Prop is 1, 3, 5 and reply 8. Opp is 2, 4, 6 and reply 7. Show a speech as "3 · P2 · Ayesha".

## Scores and the style gap

- Content is 24 to 32 and strategy 12 to 16, in steps of 0.5, for all 8 speeches, replies included.
- A team's content-and-strategy sum = content + strategy of its three substantives, plus half of its reply's content + strategy.
- The gap = the other team's sum minus the called team's sum. Below 0: Approve works as normal. From 0 up to but not including 28: show the warning and the tick "My style scores cover this"; Approve unlocks only when ticked. 28 or more: Approve stays locked. Any score or call change clears the tick.

## Answers from n8n

Read the HTTP status first: 200 ok, 400 the cuts can't be used (bad_cuts, empty_speech), 401 not signed in, 402 a limit (plan_limit on rounds, drill_limit on drills), 403 not yours, 409 not allowed now, 500 server, 504 no answer (from our own route). The reason is in `body.error`. If a field is missing, fall back to a general message. Never crash on an odd body.

## Round status, in order

draft, transcribing, cuts_ready (one-recording rounds only, waiting for the coach), judging, then ready or needs_review, then approved or rejected. Any step can go to failed. From failed: back to transcribing (Try again) or cancelled. cuts_ready can be cancelled and never times out. Stuck means 10 minutes in transcribing or judging, or 25 minutes in transcribing for a one-recording round. ready, needs_review, approved, rejected, failed and cancelled can go to deleted. n8n changes every status; the website only reads it.
