# Debrief: the contract (from Build Plan v3.1, 17 Dec 2026)

This file is for Claude Code. It holds the names, statuses and shapes everyone builds to. CLAUDE.md holds the website's rules and the look. Section numbers match the build plan, so some are missing here on purpose. Only Qazi changes this file.

## 4. The contract (v4)

Everyone builds to these exact names. Only Qazi changes this section, after a message in the group. The older parts that still hold (tables, plan limits, scores, the style gap, the judge's JSON) are in section 12.

### Round status

draft → transcribing → **cuts_ready** → judging → ready or needs_review → approved or rejected

- `cuts_ready` is new. It's only for one-file rounds and means "waiting for the coach to check the cuts". It never times out.
- 8-file rounds skip it, as before.
- Any step can go to failed. A coach can cancel from failed, from a stuck round, or from cuts_ready.
- Every status change also sets `status_at`.
- **The stuck rule:** 10 minutes, as before. For a one-file round that is transcribing, it's **25 minutes**, because AssemblyAI can take a while on a long recording. The website, Start a round and Coach's decision must all use the same numbers.

### New columns

| Table | Column | What it holds |
|---|---|---|
| rounds | upload_mode | `eight` (old way) or `one` |
| rounds | cuts | `[{"position":1,"start_ms":0,"end_ms":480000}, ...]`, always 8 |
| rounds | cuts_note | The line shown above the cuts |
| rounds | dissent | The AI's paragraph for the other side |
| rounds | final_dissent | The coach's version. The coach may edit it. |
| rounds | is_sample, sample_audio_url, sample_result | The one judged round anyone can open |
| speeches | start_ms, end_ms | Where the speech sits in the recording |
| speeches | shaky | `[{"start_ms","end_ms","text","confidence"}]`, words that were hard to hear |
| speeches | urdu | `[{"start_ms","end_ms","text"}]`, shown but not credited |
| speeches | heard | Share of words heard clearly, in percent |

### New tables

| Table | One row per | Who reads it on the website |
|---|---|---|
| round_transcripts | one-file round. `words` = `[[start_ms, end_ms, confidence, speaker, text], ...]` | The coach, own rounds only |
| whatsapp_links | linked phone | The coach, own link only |
| whatsapp_codes, whatsapp_messages | code, message | Nobody. n8n only. |
| news_headlines, news_topics | headline, topic of the day | Nobody directly. Use `news_page()`. |
| motions | drill motion, with one argument for each side | Any signed-in coach |
| drills | drill | The coach, own drills only |

### Functions

The website calls these with `supabase.rpc(...)`. n8n calls them with an HTTP Request node: `POST {Supabase URL}/rest/v1/rpc/{name}`, using the Debrief Supabase credential.

| Function | Who calls it | What it does |
|---|---|---|
| save_full_transcript(p_round, p_transcript) | Ears: done | Takes AssemblyAI's whole answer and keeps the words and times |
| cut_input(p_round) | Ears: done | Gives the short text the AI reads to find the 8 speeches |
| propose_cuts(p_round, p_cuts) | Ears: done | Saves the AI's cuts, sets cuts_ready. Send null and it saves 8 rough cuts instead. |
| apply_cuts(p_round, p_cuts) | Cuts confirmed | Writes the 8 transcripts, shaky lines and Urdu, sets judging |
| wipe_round_extras(p_round) | Coach's decision, on delete | Clears everything new |
| make_whatsapp_code(), unlink_whatsapp() | Website | A 6-digit code that lasts 15 minutes; remove the link |
| wa_receive, wa_set_body, wa_link, wa_sent, wa_history | WhatsApp in | Log, link and remember |
| wa_rounds, wa_round, wa_speaker, wa_search | WhatsApp in, as the AI's tools | One coach's debates only |
| wa_alert(p_round) | WhatsApp alert | Who to alert, and whether plain text is allowed |
| save_headlines, headlines_for_ai, save_topics | Morning news | The AI groups headlines; the database counts them |
| news_page(), get_sample_round() | Website, signed in or not | The news tab; the open judged round |
| drills_left() | Website | `{"limit":5,"used":1}` for today |
| drill_claim(p_coach, p_drill) | Drill feedback | Checks the owner and the daily limit, then starts |

### Webhooks

All are `POST https://n8n.devplusops.com/webhook/` plus the name.

| Webhook | Who calls it | How it checks the caller | Body | Answers |
|---|---|---|---|---|
| debrief-start | Website | Coach's token | round_id, retry | As before |
| debrief-decision | Website | Coach's token | As before | As before |
| **debrief-cuts** | Website, `/api/cuts` | Coach's token | round_id, cuts | 200; 400 bad_cuts or empty_speech; 401; 403 not_your_round; 409 wrong_status; 500 |
| **debrief-drill** | Website, `/api/drill` | Coach's token | drill_id | 200; 401; 402 drill_limit; 403 not_your_drill; 409 wrong_status; 500 |
| **debrief-ears** | Start a round | Secret header | round_id | 200; 401 |
| **debrief-ears-done** | AssemblyAI | Secret header | transcript_id, status | 200; 401 |
| **debrief-judge** | Cuts confirmed, Transcription done, Test runner | Secret header | round_id, mode (live or test), model, prompt_version, run | 200 at once, then it works; 401 |
| **debrief-alert** | Judge a round | Secret header | round_id | 200; 401 |
| WhatsApp Trigger node | Meta | Meta's signature, checked by the node | Meta's own | |

- **Coach's token:** copy the first nodes of "Start a round". They ask Supabase whose token it is.
- **Secret header:** `X-Debrief-Secret` must equal `callback_secret` in app_secrets. Wrong or missing: answer 401 and log a refused row.
- Error answers look like `{"error":"bad_cuts"}`.

### Files

| File | Path in the private audio bucket | Deleted |
|---|---|---|
| Whole debate | `{coach_id}/{round_id}/full` | On approve, reject, cancel or delete |
| Old way | `{coach_id}/{round_id}/1` to `/8` | Same |
| Drill | `{coach_id}/drills/{drill_id}` | As soon as the feedback is ready |

Our own short debate is public: `test-debate/full-debate.mp3`.

### Models

| Job | Model | Why |
|---|---|---|
| Judge and dissent | claude-opus-5-5 | The hardest thinking |
| Finding the cuts, WhatsApp, drill feedback | claude-sonnet-5-5 | Good and quick |
| Grouping headlines | claude-haiku-5-5 | Simple and nearly free |
| If Claude fails | The course model | Keeps the site alive until the semester ends |
| Speech to text | assemblyai-stt-3-7 | Handles Urdu and English in one sentence |

Every Claude call in n8n is an HTTP Request node, except the WhatsApp agent:

```text
POST https://api.anthropic.com/v1/messages
Credential: "Debrief Claude" (Header Auth, name x-api-key)
Headers: anthropic-version: 2026-10-21, content-type: application/json
Node option: Timeout 600000

Body: { "model": "...", "max_tokens": 32000,
  "system": "the instructions",
  "messages": [ { "role": "user", "content": "the material" } ] }

Answer:     {{ $json.content.find(c => c.type === 'text').text }}
Tokens in:  {{ $json.usage.input_tokens }}
Tokens out: {{ $json.usage.output_tokens }}
```

- Don't send a temperature. These models refuse it.
- The first item in `content` can be the model's thinking, so always pick the one whose type is `text`.
- To force a fixed JSON shape, add `"output_config": {"format": {"type": "json_schema", "schema": {...}}}`, with `"additionalProperties": false` on every object.
- Treat `stop_reason` of `max_tokens` as a failure.

### Logging

Every AI call adds a row to ai_runs: step, service, model, tokens or audio seconds, status, round_id, coach_id. New steps: `cuts`, `dissent`, `whatsapp`, `news`, `drill`. Use service `anthropic` or `assemblyai`, spelled exactly like that, or the cost comes out empty. Every node that calls something outside has its error output on, logs the reason and sets the round (or drill) to failed.

### Vercel settings to add

`N8N_CUTS_URL`, `N8N_DRILL_URL` (server only) and `NEXT_PUBLIC_WHATSAPP_NUMBER` (the test number, digits only). Redeploy after adding them.

### Who may touch which website files

| Who | Files |
|---|---|
| Qazi | Everything not listed below, including the menu, colours, landing, upload page, cuts page, rounds list, admin, `/sample`, `lib/` and `components/` |
| Michelle, once the base look is merged | `app/(coach)/rounds/[id]/review/`, `app/(coach)/rounds/[id]/RoundView.tsx`, `lib/pdf.ts`, `lib/findQuote.ts` |
| Wania | `app/news/`, `app/(coach)/drills/`, `app/api/drill/` |

## 12. The older contract, still in force

Carried over from v2.4, so you only need this one file. Where section 4 differs, section 4 wins.

**Speech positions, everywhere:** 1 P1 · 2 O1 · 3 P2 · 4 O2 · 5 P3 · 6 O3 · 7 OR (Opp reply) · 8 PR (Prop reply). Prop is 1, 3, 5 and 8. Opp is 2, 4, 6 and 7.

### Tables we already have

| Table | Columns |
|---|---|
| coaches | id (the sign-in id), email, name, plan (free, coach, owner), plan_changed_at, is_owner, created_at |
| rounds | id, coach_id, motion, info_slide, prop_team, opp_team, consent_given, consent_at, settings (fixes_per_speaker 1 to 3, length short or full, scores_in_pdf), status, status_at, counts_to_plan, ai_call (prop, opp), ai_confidence (high, medium, low), ai_output (the whole judge JSON), needs_full_review, review_reason, final_call, final_decision, final_team_feedback (prop, opp), style_gap_confirmed, prompt_version, created_at, approved_at |
| speeches | id, round_id, coach_id, position, speaker_name, assemblyai_id, transcript, transcript_status (waiting, done, error), content, strategy, draft_feedback, final_feedback (both: worked, fixes, next_round) |
| ai_runs | id, round_id, coach_id, step, service, model, audio_seconds, tokens_in, tokens_out, status (worked, failed, refused), reason, ms_taken, prompt_version, created_at |
| rates | service, model, rs_per_audio_hour, rs_per_1k_tokens_in, rs_per_1k_tokens_out, source, as_of |
| test_runs | id, round_id, run, model, prompt_version, call, confidence, deciding_clash (its title), needs_full_review, review_reason, tokens_in, tokens_out, ai_output, created_at |
| app_secrets | name, value. One row: callback_secret. Only n8n reads it. |

Functions and views that stay: `upgrade_to_coach()`, `is_owner()`, `usage_for(coach_id)`; `usage_this_month`, `admin_coaches`, `admin_failures`, `ai_runs_costed`. The admin views return rows to the owner only.

### Rules

- **A coach sees only their own rows.** Row locks on every table do this, not the website.
- **Plans:** Free 2 rounds a month, Coach 12 for Rs 3,500, owner no limit. A round counts when the coach sends it. A retry never counts twice. A cancelled round is given back, a deleted one isn't. Months are Pakistan time. n8n checks the limit (Start a round); the website only shows it.
- **debrief-start answers:** 200 ok · 401 not_signed_in · 403 not_your_round · 402 plan_limit (used, limit, resets_on) · 409 wrong_status · 500 server.
- **debrief-decision** takes round_id, action (approve, change_call, reject, cancel, delete), new_call and style_gap_confirmed. Answers: 200 · 401 · 403 · 409 wrong_status, style_gap_unconfirmed, style_gap_impossible or decision_missing · 500.
- **The website gives n8n 20 seconds to answer.** A workflow the website calls answers as soon as its checks pass, then does the slow work.
- **A failed delete** of a recording doesn't fail the round. Log it as "audio not deleted", so the owner sees it and removes it by hand.

### Scores and the style gap

- Content 24 to 32 and strategy 12 to 16, in steps of 0.5, for all 8 speeches. Debrief never scores style and never shows a total.
- A score the AI gives off the scale is moved onto it (33 becomes 32), and the round goes to needs_review with the reason.
- A team's content-and-strategy sum is its three main speeches plus half its reply. The gap is the other team's sum minus the called team's sum.
- Gap below 0: approve as normal. From 0 to under 28: the coach must tick "My style scores cover this". 28 or more: approve stays locked, because style can move a team 28 points at most. Coach's decision checks this again on the server.
- Changing the call empties the decision text. Approve needs a new one.

### What the judge gets and gives back

It gets judge prompt v1 as the system message. The user message holds the motion, info slide (or "none"), team names, the three settings, then the 8 transcripts in order, each headed like "3 · P2 · Ayesha".

It gives back one JSON object:

```json
{ "burdens": {"prop":"","opp":""},
  "clashes": [ {"title":"","prop_case":"","opp_case":"","winner":"prop","margin":"close","tipping_point":"","quotes":[{"position":3,"text":""}]} ],
  "deciding_clash": 1, "call": "prop", "confidence": "medium", "other_way_clash": "",
  "speeches": [ {"position":1,"content":28.5,"strategy":14,"score_reason":"","worked":"","fixes":[""],"next_round":""} ],
  "check_me": [ {"rank":1,"position":4,"quote":"","why":"","could_change_winner":true} ],
  "flags": {"unclear":[],"urdu_skipped":[],"timing":[],"label_changes":[],"ignored_instructions":[]},
  "needs_full_review": false, "review_reason": "", "decision_text": "", "team_feedback": {"prop":"","opp":""} }
```

`deciding_clash` counts from 1. `speeches` always has all 8. `margin` is close, clear or dominant.
