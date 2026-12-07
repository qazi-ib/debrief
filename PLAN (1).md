# Debrief build plan v2.4 (6 Dec 2026), website extract

Sections 1 (the seven rules), 3 (the contract) and 5 (the website) of the group's build plan, unchanged, plus the message list from section 8. Only Ibrahim changes section 3.

## 1. How we work: the seven rules

**Seven rules.** These come from the brief and the professor. Break one and we lose marks.

1.  No code by hand. Claude writes all of it. You must be able to explain every page or node you own.

2.  Build every n8n node by hand, in your own account. Never import workflow JSON: the professor dislikes it. Exporting for the hand-in is fine.

3.  The AI makes the judgements: the winner, the content and strategy scores, the confidence, and whether a round needs a full review. Fixed rules ("are all 8 transcripts in?", "is this coach over the limit?", "is the called team ahead on content and strategy?") use IF nodes. Data work uses Supabase nodes. A Code node is allowed only for formatting or arithmetic, never for a decision.

4.  Keys and passwords never go in a chat, a Claude chat, WhatsApp or the repo. They go straight into n8n credentials or Vercel settings. If two people need the same key, pass it on a call or in person.

5.  Done means it works on the live address, on a phone, signed in as a new account made with an email that is not on our Supabase team.

6.  Every number is measured or labelled "estimate", and it is the same number everywhere it appears. No made-up users, quotes or counts.

7.  Every promise is built, or the words come off. If a page, the report or the demo says Debrief does something, it works for a stranger, or it is marked "works only for us" or "not built". A feature we call finished that then fails for the markers costs double.


## 3. The contract (v3.4, 6 Dec)

Everyone builds to these names, statuses and shapes. That is what lets the website, the database and the n8n workflows be built apart and still fit together. If your Claude wants a table, column or status that isn't here, stop and ask Ibrahim. Where the design doc (22 Nov) disagrees with this plan, this plan wins: it is newer and already includes the 15 Nov feedback. The design doc still shows style boxes and "Upload a better file"; neither is built.

**Stack.**

- Website: Next.js, built with Claude Code, code on GitHub, hosted free on Vercel.

- Database, sign-in and audio files: one Supabase project, free plan.

- Engine: the course n8n, https://n8n.devplusops.com. Wania's workflows live in her account and Michelle's in hers. Nothing is imported or moved.

- Transcription: AssemblyAI, one job per speech, called only from n8n.

- Judging: the course model, through n8n's AI node. A second model is used for the B13 comparison, and goes live only if it wins (section 4, Model B).

**Sign-in.** Supabase email and password. In Supabase's Authentication settings, Confirm email is off, because Supabase's built-in email only reaches people on our Supabase team, so a marker's confirmation would never arrive. The Site URL and redirect URLs are the Vercel address.

**Speech positions, in WSDC speaking order.** 1 P1 · 2 O1 · 3 P2 · 4 O2 · 5 P3 · 6 O3 · 7 OR (Opp reply) · 8 PR (Prop reply). The number means the same thing everywhere: tables, file names and the judge's output.

**Tables.** Wania creates them. Row locks are on for every table.

| **Table**   | **One row per**                                                  | **Columns**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
|-------------|------------------------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| coaches     | account                                                          | id (same as the sign-in user id), email, name, plan (free, coach, owner), plan_changed_at, is_owner, created_at                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| rounds      | round                                                            | id, coach_id, motion, info_slide, prop_team, opp_team, consent_given, consent_at, settings (fixes_per_speaker 1 to 3, length short or full, scores_in_pdf true or false), status, status_at, counts_to_plan, ai_call (prop, opp), ai_confidence (high, medium, low), ai_output (the whole judge JSON), needs_full_review, review_reason, final_call, final_decision (the decision text the coach approves), final_team_feedback (prop, opp), style_gap_confirmed (the gap Workflow 3 worked out when the coach confirmed it, or empty), prompt_version, created_at, approved_at |
| speeches    | speech, 8 per round                                              | id, round_id, coach_id, position (1 to 8), speaker_name, assemblyai_id, transcript, transcript_status (waiting, done, error), content, strategy, draft_feedback (worked, fixes, next_round, as the AI wrote them), final_feedback (the same shape, as the coach leaves it)                                                                                                                                                                                                                                                                                                      |
| ai_runs     | call to AssemblyAI or a model, plus every refused or failed call | id, round_id, coach_id, step (transcribe, judge, test, webhook, decision, website, cleanup), service, model, audio_seconds, tokens_in, tokens_out, status (worked, failed, refused), reason, ms_taken, prompt_version, created_at                                                                                                                                                                                                                                                                                                                                               |
| rates       | paid service or model                                            | service, model, rs_per_audio_hour, rs_per_1k_tokens_in, rs_per_1k_tokens_out, source, as_of                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| test_runs   | test round judged once by the test runner                        | id, round_id, run (for example run2, model_b), model, prompt_version, call, confidence, deciding_clash (the title of the clash the AI named), needs_full_review, review_reason, tokens_in, tokens_out, created_at                                                                                                                                                                                                                                                                                                                                                               |
| app_secrets | secret                                                           | name, value. One row: callback_secret, a long random string made by SQL. Only n8n can read it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

Rounds made by the owner account are test rounds. There is no separate test flag.

**Who can change what.** On top of the row locks, a coach may touch only what the middle column says. Everything else is changed only by n8n, which uses the service key.

<table>
<colgroup>
<col style="width: 15%" />
<col style="width: 46%" />
<col style="width: 38%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>Table</strong></th>
<th><strong>A coach, from the website, may</strong></th>
<th><strong>Only n8n, or Wania by hand, may</strong></th>
</tr>
</thead>
<tbody>
<tr class="odd">
<td>coaches</td>
<td>Read their own row. Upgrade only through the database function upgrade_to_coach(), which can only move free to coach.</td>
<td>Set plan, plan_changed_at and is_owner. The owner account is set by hand in SQL.</td>
</tr>
<tr class="even">
<td>rounds</td>
<td><p>Add a round, filling only motion, info_slide, prop_team, opp_team, consent_given, consent_at and settings. The rest take their defaults (status draft).</p>
<p>Read their own rounds.</p>
<p>While the round is ready or needs_review: edit final_decision and final_team_feedback.</p></td>
<td>Everything else: status, status_at, counts_to_plan, every ai_ column, final_call, style_gap_confirmed, approved_at.</td>
</tr>
<tr class="odd">
<td>speeches</td>
<td><p>Add the round's 8 speeches, filling only round_id, position and speaker_name.</p>
<p>Read their own.</p>
<p>While the round is ready or needs_review: edit content, strategy and final_feedback.</p></td>
<td>transcript, transcript_status, assemblyai_id, draft_feedback.</td>
</tr>
<tr class="even">
<td>ai_runs</td>
<td>Add a row with step website only (the 20-second and 10-minute rules).</td>
<td>Everything else.</td>
</tr>
<tr class="odd">
<td>rates, test_runs, app_secrets</td>
<td>Nothing.</td>
<td>Everything. The owner sees rates through ai_runs_costed; Fasih reads test_runs in Supabase.</td>
</tr>
<tr class="even">
<td>audio bucket</td>
<td>Upload and read files only inside their own folder. No replacing.</td>
<td>Make signed links and delete files.</td>
</tr>
</tbody>
</table>

coach_id fills itself from the signed-in user (its default is auth.uid()), and the row locks check it on every read and write.

**Grants.** New Supabase projects don't show a new table, view or function to the website or to n8n until it is granted. Wania's SQL grants everything to service_role (n8n), only what the table above allows to authenticated (coaches), and nothing to anon.

**Functions.** upgrade_to_coach(): moves the caller from free to coach and sets plan_changed_at. is_owner(): true only for the owner account. usage_for(coach_id): the rounds this coach has used this month, their limit and the date they come back. Workflow 1 and the usage_this_month view both use usage_for(), so the number is the same everywhere.

**Views.** A view runs with its maker's rights and skips row locks unless it checks the caller itself, so each one does.

- usage_this_month: only the caller's own row (used, limit, resets_on), from usage_for().

- admin_coaches, admin_failures, ai_runs_costed: rows only when is_owner() is true. Everyone else gets nothing.

**Plan rules.**

- Free: 2 rounds a month. Coach: 12 a month at Rs 3,500 (tentative). Owner: no limit, for running the test set.

- A round counts when the coach presses Judge. A retry never counts twice.

- A round that fails and is then cancelled is given back. A deleted round is not.

- Months are calendar months, Pakistan time. Rounds come back on the 1st.

- The limit is checked in n8n (Workflow 1). The website only shows it.

**Files.** Bucket audio (private): {coach_id}/{round_id}/{position}, with no file extension; the website sets the file's type when it uploads. Each file must be audio and under 50 MB, the free Supabase plan's limit per file; the page checks this, and the bucket refuses anything else. Files go straight from the browser to Storage, never through the server routes, which can't take a request over 4.5 MB. The free plan holds 1 GB of files in all, which is why audio is deleted as rounds finish. n8n builds every path from the round's ids and never takes a path from the website. Bucket test-debate (anyone may download): 1-P1.mp3 to 8-PR.mp3.

**Round status, in order.** draft → transcribing → judging → ready or needs_review → approved or rejected. Any step can go to failed. From failed, the round goes back to transcribing (Try again) or to cancelled (given back). A round that is ready, needs_review, approved, rejected, failed or cancelled can go to deleted. n8n sets status_at every time it changes the status.

**Stuck rounds.** If a round sits in transcribing or judging for 10 minutes (from status_at), the website treats it as failed: it shows the failure screen and adds one failed row to ai_runs (step website, reason "no answer for 10 minutes"). Try again and Cancel then work on it as if it had failed.

**Errors in n8n.** Every node that calls Supabase, AssemblyAI or a model has its error output on (the node's Settings: On Error, then Continue (using error output)), so no failure is silent.

- In a workflow the website calls (Workflows 1 and 3), before it has answered: log the reason in ai_runs and answer 500 server. The website shows "Something on our side didn't work. Nothing is lost."

- Everywhere else (Workflow 2, "Judge a round" in live mode, and Workflow 1 after it has answered): set the round to failed, with status_at, and log the reason. The coach sees the failure screen straight away.

- In test mode, "Judge a round" only logs the error. The live round is never touched.

- One exception: a failed delete (our audio file, or AssemblyAI's copy) doesn't fail the round or the coach's action, because the real work is already saved. It is logged with the reason "audio not deleted", so the owner sees it on /admin and deletes it by hand.

- If n8n or Supabase is down, or a callback never comes, nothing can record the failure in time. Those cases are what the 10-minute rule is for.

**Webhooks.** Each one is POST https://n8n.devplusops.com/webhook/ plus its name, using the production URL. The website reads the addresses from its settings, never from its code.

<table>
<colgroup>
<col style="width: 21%" />
<col style="width: 45%" />
<col style="width: 32%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>Webhook</strong></th>
<th><strong>Caller check</strong></th>
<th><strong>Body and answers</strong></th>
</tr>
</thead>
<tbody>
<tr class="odd">
<td><p><strong>debrief-start</strong></p>
<p>In Wania's account.</p>
<p>Called by the website's server route.</p></td>
<td><p>The coach's Supabase token, as Authorization: Bearer.</p>
<p>An HTTP Request node asks Supabase whose token it is (GET {Supabase URL}/auth/v1/user, with the public key as apikey). An IF node checks the round is theirs. Every refusal is logged.</p></td>
<td><p>Body: round_id, retry (true or false).</p>
<p>Answers: 200 ok · 401 not_signed_in · 403 not_your_round · 402 plan_limit (used, limit, resets_on) · 409 wrong_status · 500 server.</p></td>
</tr>
<tr class="even">
<td><p><strong>debrief-transcript</strong></p>
<p>In Michelle's account.</p>
<p>Called by AssemblyAI.</p></td>
<td><p>Header X-Debrief-Secret. The Webhook node's authentication is None; an IF node compares the header with callback_secret from app_secrets. Missing or wrong: 401, logged.</p>
<p>Then it checks the transcript_id belongs to a speech that is still waiting. If not, it is ignored and logged.</p></td>
<td><p>Body: transcript_id, status (AssemblyAI sends these).</p>
<p>Answers: 200 · 401.</p></td>
</tr>
<tr class="odd">
<td><p><strong>debrief-decision</strong></p>
<p>In Wania's account.</p>
<p>Called by the website's server route.</p></td>
<td>Same as debrief-start.</td>
<td><p>Body: round_id, action (approve, change_call, reject, cancel, delete), new_call (change_call only), style_gap_confirmed (approve only: true when the coach ticked "My style scores cover this").</p>
<p>Answers: 200 ok · 401 · 403 · 409 wrong_status, style_gap_unconfirmed, style_gap_impossible or decision_missing · 500.</p></td>
</tr>
</tbody>
</table>

We don't use the Webhook node's built-in Header Auth: it turns a wrong header away with a 403 before the workflow runs, so nothing can be logged.

The website calls both webhooks from its own server routes, /api/start and /api/decision, passing the coach's token. The browser never calls n8n directly, so there is no CORS to set up. If n8n doesn't answer within 20 seconds, the route writes one failed row to ai_runs (step website) and the page shows the failure screen. Both server routes set maxDuration = 30 seconds, so Vercel never cuts them off before that row is written. Workflow 1 answers as soon as its checks pass and the round is counted, then sends the AssemblyAI jobs, so the website gets its answer well inside 20 seconds. The website shows progress by reading rounds.status from Supabase every 5 seconds. n8n never calls the website.

**Scores, and the style-gap check.** Debrief judges content and strategy. Style (40% of the WSDC mark) is the coach's, on their own ballot, so it appears nowhere in Debrief: no style boxes, no style in the JSON, and no team totals on any page or in the PDF. The one WSDC rule that still reaches us is that a team can't win on fewer points, so Debrief checks the gap that style would have to cover.

- The AI gives content (24 to 32) and strategy (12 to 16), in steps of 0.5, for all 8 speeches. The coach can change both. The database refuses a score outside its range or off the 0.5 steps.

- Nothing should ever reach that refusal. A score the AI gives off the scale is snapped onto it before it is saved: round to the nearest 0.5, then hold it inside the range (27.3 becomes 27.5, 33 becomes 32, 23 becomes 24). The round then goes to Needs full review, with a reason naming the speech, what the AI gave and what Debrief set it to. ai_output keeps the AI's original numbers. On the review page, the score boxes accept only scores on the scale.

- Every score is stored and typed on the substantive scale, replies too. A reply is halved only when a team's sum is added up.

- A team's content-and-strategy sum is the content + strategy of its three substantives, plus half its reply's content + strategy. It is always called "content and strategy", never a total.

- The gap is the other team's sum minus the called team's sum.

- Gap below 0 (the called team is ahead): Approve works as normal, with no extra step.

- Gap 0 or more, but below 28 (the called team is behind or level): the page says "Opp leads by 2.5 on content and strategy. For Prop to win, your style scores must put Prop more than 2.5 ahead of Opp." Approve unlocks only after the coach ticks "My style scores cover this."

- Gap 28 or more: no style scores can cover it, because style can move a team at most 28 points (8 on each of three substantives, 4 on the reply). Approve stays locked until the coach changes the call or a score.

- The tick covers one gap only. Any change to a score or the call clears it.

- Changing the call clears the decision text, because it argues for the old winner. The AI's version stays visible beside the box, and Approve needs a new decision text.

- Workflow 3 works the gap out again from the saved scores before it approves, so the checks hold even if someone gets round the page: a gap of 28 or more answers style_gap_impossible; a called team behind or level without style_gap_confirmed true answers style_gap_unconfirmed; an empty decision text answers decision_missing. It saves the gap it worked out in style_gap_confirmed, so every approval can be traced.

**Judge input.** What "Judge a round" sends the model:

- System message: Ibrahim's prompt, in the prompt_version asked for.

- User message, in this order: the motion; the info slide (or "none"); the Prop and Opp team names; the three settings; then the 8 transcripts in speaking order, each headed with its number, code and the speaker's first name, for example "3 · P2 · Ayesha".

**Judge output.** One JSON object and nothing else. Ibrahim's prompt produces it, n8n's Structured Output Parser checks it, and the review page and the PDF read it.

```json
{
  "call": "prop",
  "confidence": "medium",
  "deciding_clash": 2,
  "other_way_clash": "One line: the clash a fair judge could see the other way",
  "needs_full_review": false,
  "review_reason": "",
  "burdens": { "prop": "What Prop had to prove", "opp": "What Opp had to prove" },
  "clashes": [
    { "title": "", "prop_case": "", "opp_case": "", "winner": "prop",
      "margin": "close", "tipping_point": "",
      "quotes": [ { "position": 3, "text": "" } ] }
  ],
  "speeches": [
    { "position": 1, "content": 28.5, "strategy": 14, "score_reason": "",
      "worked": "", "fixes": ["", ""], "next_round": "" }
  ],
  "check_me": [
    { "rank": 1, "position": 4, "quote": "", "why": "", "could_change_winner": true }
  ],
  "decision_text": "The decision for students, in the Manual's order, under 1,000 words",
  "team_feedback": { "prop": "", "opp": "" },
  "flags": { "unclear": [], "urdu_skipped": [], "timing": [], "label_changes": [],
             "ignored_instructions": [] }
}
```

- deciding_clash is the number of the clash that decided the round, counting from 1 in clashes. A10's clash match compares that clash's title with the ballot's one line.

- margin is close, clear or dominant.

- speeches holds all 8 positions. Positions 7 and 8 are scored on the substantive scale and never halved here.

- fixes holds at most settings.fixes_per_speaker items.

- check_me holds at most 5 items, ranked by how much each could change the result, each with an exact quote from the transcript.

- ignored_instructions lists the position of any speech that tried to tell the judge what to do (B14). Any entry there means needs_full_review is true.

- There is no style anywhere in the JSON.

**Settings names.** Vercel, for the browser: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY. Vercel, for the server routes only (never NEXT_PUBLIC\_): N8N_START_URL, N8N_DECISION_URL. n8n credentials, with the same names in both accounts: Debrief Supabase (the Supabase URL and service key) and Debrief AssemblyAI (Wania and Michelle). Michelle only: Debrief course model and Debrief model B. The callback secret is not a credential: it lives in app_secrets, so nobody types or sees it. The public key may be typed into the token-check node, since it is public anyway.


## 5. Ibrahim — the website, the judge prompt, the checkpoints

You own every page on one live address. Every A1 to A3 mark is scored there, so it comes first. You also write the judge prompt, because only you can, and you run the checkpoints. Umair builds the pricing and privacy pages on his own branch, and you merge them.

**Setup, today.** Create the GitHub repo debrief and add all five of us. Link it to Vercel so every push goes live and every branch gets its own preview address. Put the four settings from section 3 into Vercel. Build every page phone-first, 375 px wide.

**Pages, in build order.**

<table>
<colgroup>
<col style="width: 4%" />
<col style="width: 17%" />
<col style="width: 53%" />
<col style="width: 9%" />
<col style="width: 14%" />
</colgroup>
<thead>
<tr class="header">
<th><strong>#</strong></th>
<th><strong>Page</strong></th>
<th><strong>What it must do</strong></th>
<th><strong>Brief</strong></th>
<th><strong>Due</strong></th>
</tr>
</thead>
<tbody>
<tr class="odd">
<td>1</td>
<td>The skeleton</td>
<td><p>Email sign-up, sign-in, sign-out.</p>
<p>/new: motion, info slide, team names, 8 first names, 8 audio files (each must be audio and under 50 MB; anything else is refused on the page with the reason), a required permission tick saved with its time, and the three feedback settings.</p>
<p>On submit: save the round and its 8 speeches, upload each file to {coach_id}/{round_id}/{position} with its file type, straight from the browser to Storage (never through a server route), then call debrief-start through the server route /api/start.</p>
<p>/rounds/[id]: status and the raw result, refreshed every 5 seconds. No styling.</p></td>
<td>A2, A3</td>
<td>Mon 7 Dec</td>
</tr>
<tr class="even">
<td>2</td>
<td>Review</td>
<td><p>At /rounds/[id]/review. Call, confidence, the other-way clash, the clashes with the deciding one marked, Check me here with quotes, and any ignored instructions (B14). A banner for Needs full review, with its reason.</p>
<p>For each speech: content and strategy, editable. The boxes accept only scores on the scale (content 24 to 32, strategy 12 to 16, steps of 0.5); anything else is refused on the page with a plain message, such as "32 is the highest content score." Each team's content-and-strategy sum, replies halved, labelled exactly that and recomputed as the coach types. No style and no totals anywhere.</p>
<p>The style-gap check, exactly as section 3 says: the warning and the tick when the called team is behind or level; Approve locked when the gap is 28 or more; any score or call change clears the tick.</p>
<p>Every feedback line, score and the decision text editable, and saved to Supabase (only the columns section 3 allows). If a save fails, say so and keep what the coach typed.</p>
<p>Change the call: the decision box empties and the AI's version shows beside it; Approve needs a new decision text. Reject and Delete. All three go through debrief-decision.</p>
<p>Approve first saves any unsaved edits, then calls debrief-decision through /api/decision, with style_gap_confirmed true when the coach ticked. If it answers a 409, say why in plain words.</p></td>
<td>A4, B7</td>
<td>Tue 8 Dec</td>
</tr>
<tr class="odd">
<td>3</td>
<td>The PDF</td>
<td>Made in the browser from the approved round. Page 1 is the decision. Then one page per speaker: what worked, up to the chosen number of fixes, one thing for next round. Scores only if the coach chose them: content and strategy per speaker, under the line "Content and strategy only. Style is your coach's." No team sums or totals anywhere. Download only after approval.</td>
<td>B8</td>
<td>Tue 8 Dec</td>
</tr>
<tr class="even">
<td>4</td>
<td>Your rounds /rounds</td>
<td>Every round with status, date and PDF. A plan meter ("1 of 2 used, back on 1 Jan"). An Upgrade button that calls upgrade_to_coach() (test mode, no payment). Delete on each round, with a confirm that says it can't be undone and doesn't give the round back.</td>
<td>A3, A7</td>
<td>Tue 8 Dec</td>
</tr>
<tr class="odd">
<td>5</td>
<td>Landing /</td>
<td>One line saying who it's for, what it does and what it costs. Both plans. Any preview labelled Sample. Links to pricing, privacy and sign-up. No invented users or quotes.</td>
<td>A1</td>
<td>Wed 9 Dec</td>
</tr>
<tr class="even">
<td>6</td>
<td>Failure screen and limits</td>
<td><p>Progress in plain words. The failure screen says what broke and which speech (Umair's wording), then offers Try again or Cancel (through debrief-decision; the round is given back). When one file is bad, the message says to cancel and start a new round with a better file for that speech.</p>
<p>If n8n doesn't answer within 20 seconds, the server route writes one failed row to ai_runs (step website) and the page shows the failure screen. If a round sits in transcribing or judging for 10 minutes, the page does the same. n8n can't log its own outage.</p>
<p>On /new: the plan-limit message on a 402, and a "No recording? Download our test debate" link.</p></td>
<td>A7, A9</td>
<td>Wed 9 Dec</td>
</tr>
<tr class="odd">
<td>7</td>
<td>Admin /admin</td>
<td>Owner only; anyone else gets "Page not found". Reads Wania's views: every coach, rounds used, cost in Rs, every failed or refused run. A month picker.</td>
<td>A8</td>
<td>Wed 9 Dec</td>
</tr>
<tr class="even">
<td>8</td>
<td>Welcome /welcome, only if time</td>
<td>Three steps with a progress bar: download the test debate, upload it, review it and download the PDF.</td>
<td>B10</td>
<td>Thu 10 Dec</td>
</tr>
</tbody>
</table>

**You receive.** From Wania: the Supabase address, the public key, the tables, the locks and the audio bucket (today), upgrade_to_coach() and the debrief-start and debrief-decision addresses (Mon 7 Dec), the views (Tue 8 Dec). From Umair: the wording and the test-debate files (Mon 7 Dec), the pricing and privacy pages as a branch (Tue 8 Dec). The judge JSON in section 3 is the review page's spec.

**Never.** Call n8n from the browser. Call AssemblyAI or the model from the website. Put any key other than the Supabase public key in the code. Write a column that section 3 keeps for n8n.

**Done when.** A stranger on a phone signs up, uploads the test debate, approves, downloads the PDF, and finds it in Your rounds the next day.


## From section 8: the messages Umair writes (placeholders until WORDING.md exists)

**Messages to write (item 1).** One plain message for each:

- Part of a speech can't be made out, or a file can't be read: name the speech, then say what to do: Try again, or Cancel this round (it won't count) and start a new one with a better file for that speech.

- AssemblyAI or the model returns an error: "Something on our side didn't work. Nothing is lost." and Try again.

- n8n doesn't answer the website: the same message and Try again. The ballot and files stay saved.

- No answer for 10 minutes: the same choices as a failure.

- The file isn't audio: refused, with the reason.

- File over 50 MB: "This file is over 50 MB. Save it as MP3 and try again."

- Over the plan limit: rounds used, the limit, the date they come back, and Upgrade.

- The style gap: the other team's lead on content and strategy, how far ahead the coach's style scores must put the called team, and the tick "My style scores cover this."

- A gap of 28 or more: no style scores can cover it, so change the call or a score.

- A changed call: the decision text now argues for the old winner, so write a new one.

- The Needs full review reasons, which Michelle's workflow writes word for word: the AI's scores don't match its call; the AI gave a score off the scale and Debrief corrected it (which speech, what it gave, what it became); a speech is missing; the AI didn't give a valid deciding clash.

- A score typed off the scale on the review page ("32 is the highest content score.").

- A save on the review page that failed: what the coach typed is kept, try again.

