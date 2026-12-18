# Debrief — Website wording (Umair, item 1)

Dec 7, 2026 · @Umair

## How to use this doc

This doc has every line of website text that section 8 of the plan
(v2.4) asks Umair for. It follows the plan, so it covers only what we
build: no style, no totals, no email, no Google sign-in, no sample
round.

- Text in quotes is the exact wording. Use it as written.

- Words in braces are filled in by the page: {n} is the speech number (1
  to 8), {code} is P1, O1, P2, O2, P3, O3, OR or PR, {name} is the
  speaker's first name, {prop} and {opp} are the team names, {called} is
  the team the coach called, {other} is the other team.

- Michelle's workflow writes the Needs full review reasons word for
  word, so she uses the same lines.

**Open questions for Ibrahim**

1.  Price: should the page say "(tentative)" after Rs 3,500? This doc
    leaves it out and says plainly that Upgrade is test mode, with no
    payment.

2.  Audio deleted "after 14 days" appears nowhere. Add it to the privacy
    page only if Workflow 4's clean-up is built.

3.  Two Needs full review reasons come from your judge prompt, not from
    Michelle's checks (a speech that gave the judge an instruction, and
    recordings that aren't a debate). Suggested lines are in the review
    section, if you want the prompt to use them.

## Landing page (/)

The homepage is a scroll: one short line on each full-screen photo.

**Under the first screen**

"For World Schools debate coaches."

**The lines, one per stop**

1.  "Upload a debate."
2.  "Get the decision." Then, chalked on the board: "Proposition wins",
    tagged "Sample".
3.  "The reasoning."
4.  "Feedback for every speaker."
5.  "You make the final call."

For screen readers, under "Upload a debate.": "One recording splits into
the 8 speeches: 1, 3, 5 and 8 to Prop on the left, 2, 4, 6 and 7 to Opp
on the right."

**The Sample lines** (made up, always tagged "Sample")

- Prop's sheet: "Prop showed the harm is happening now, and that their
  plan reaches it first."
- Opp's sheet: "Opp's best answer came in the reply, too late to weigh
  against it."
- Read out with the ring: "The stronger case."
- 4 · O2's feedback: "Answer Prop's main example first, then build your
  own."

**The two plans**

| Plan  | Wording                                  | Button                  |
|-------|------------------------------------------|-------------------------|
| Free  | "Rs 0" · "2 rounds a month"              | "Sign up free"          |
| Coach | "Rs 3,500 a month" · "12 rounds a month" | "Sign up, then upgrade" |

Under the plans, small: "Test mode for now. No payment is taken."

**Labels and links**

- On any preview picture: "Sample"

- Buttons: "Sign up free" · "Sign in"

- Links: "Pricing" · "Privacy"

## New round page (/new)

**Consent tick**

- The tick: "I have permission to record these speakers."

- Link beside it: "How we use the recordings" (goes to the privacy page)

- The main button: "Judge this debate"

- Under Judge this debate, while the box is not ticked: "Tick the
  permission box to judge this round."

- Under Judge this debate, once the box is ticked but something is
  still empty: "Still needed to judge this round: {list}." The list
  names only what is missing, in the form's order, for example "the
  recording, the Opp team name and 2 first names".

**File checks, on the page**

| When                   | Message                                                                         |
|------------------------|---------------------------------------------------------------------------------|
| The file isn't audio   | "{filename} isn't an audio file. Choose an audio file for speech {n} ({code})." |
| The file is over 50 MB | "This file is over 50 MB. Save it as MP3 and try again."                        |

**Test debate link**

"No recording? Download our test debate." Under it, small: "Upload the 8
files here like any round. It counts as one of your rounds."

**Over the plan limit (answer 402)**

- Free plan: "You've used {used} of your {limit} rounds this month. They
  come back on {resets_on}." Button: "Upgrade to Coach"

- Coach plan: the same first sentence, with no Upgrade button.

**Other answers when Judge this debate is pressed**

| Answer             | Message                                                                                            |
|--------------------|----------------------------------------------------------------------------------------------------|
| 401 not_signed_in  | "You're signed out. Sign in, then press Judge this debate again. Your ballot and files are saved." |
| 403 not_your_round | "This round belongs to another account."                                                           |
| 409 wrong_status   | "This round has already started. Refresh the page to see where it is."                             |

The 500 answer, and no answer within 20 seconds, use the failure screen
in the next section.

## Round page: progress and failures (/rounds/\[id\])

**Progress, by status**

| Status       | Wording                                                                                        |
|--------------|------------------------------------------------------------------------------------------------|
| draft        | "Not started yet."                                                                             |
| transcribing | "Writing out the 8 speeches. You can close this page and come back from Your rounds."          |
| judging      | "Judging the round. You can close this page and come back from Your rounds."                   |
| ready        | "Your draft is ready to check." Button: "Check the draft"                                      |
| needs_review | "Your draft is ready. It needs a full review before you approve it." Button: "Check the draft" |
| approved     | "Approved." Button: "Download PDF"                                                             |
| rejected     | "Rejected. The audio has been deleted."                                                        |
| cancelled    | "Cancelled. This round doesn't count towards your plan."                                       |

**Failure screen**

Every failure offers two buttons: "Try again" · "Cancel round".

| What broke                                            | Message                                                                                                                                                                                              |
|-------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| A speech can't be made out, or its file can't be read | "We couldn't turn speech {n} ({code}, {name}) into text. Try again, or cancel this round and start a new one with a better file for that speech. A cancelled round doesn't count towards your plan." |
| AssemblyAI or the model returns an error              | "Something on our side didn't work. Nothing is lost."                                                                                                                                                |
| n8n doesn't answer the website within 20 seconds      | "Something on our side didn't work. Nothing is lost. Your ballot and files are saved."                                                                                                               |
| No answer for 10 minutes                              | "We've had no answer for 10 minutes. Something on our side didn't work. Nothing is lost."                                                                                                            |
| A file got past the page but isn't audio              | "Speech {n} ({code}, {name}) isn't an audio file we can read. Cancel this round and start a new one with an audio file for that speech."                                                             |

**Cancel confirm**

"Cancel this round? It won't count towards your plan, and its audio will
be deleted." Buttons: "Cancel round" · "Keep it"

## Review page (/rounds/\[id\]/review)

**Needs full review banner**

Title: "Needs full review". Under it: "Check these before you approve:"
then one reason per line.

Michelle's workflow writes these reasons word for word:

| Check that failed                               | Reason                                                                                                                                  |
|-------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------|
| The AI's scores don't match its call            | "The AI called the round for {called}, but its scores don't put {called} ahead on content and strategy. Check the call and the scores." |
| A score was off the scale                       | "The AI gave speech {n} a {content or strategy} score of {given}. Debrief set it to {set}. Check it."                                   |
| A speech is missing (the position is known)     | "The AI's draft has nothing for speech {n} ({code}). Score it and write its feedback before you approve."                               |
| A speech is missing (the position is not known) | "The AI's draft is missing a speech. Check that all 8 have scores and feedback."                                                        |
| No valid deciding clash                         | "The AI didn't say which clash decided the round. Check the clashes before you approve."                                                |

Suggested lines for Ibrahim's judge prompt:

| Prompt finds                                  | Reason                                                                                  |
|-----------------------------------------------|-----------------------------------------------------------------------------------------|
| A speech told the judge what to do            | "Speech {n} ({code}) told the judge how to decide. Debrief ignored it. Check the call." |
| The recordings aren't a debate on this motion | "These recordings don't sound like a debate on this motion."                            |
| A speech is empty                             | "Speech {n} ({code}) has no speech in it."                                              |

**Score boxes**

| Typed             | Message                                             |
|-------------------|-----------------------------------------------------|
| Content above 32  | "32 is the highest content score."                  |
| Content below 24  | "24 is the lowest content score."                   |
| Strategy above 16 | "16 is the highest strategy score."                 |
| Strategy below 12 | "12 is the lowest strategy score."                  |
| Not a step of 0.5 | "Scores go up in steps of 0.5, such as 27 or 27.5." |

Each team's sum is labelled: "{team}: content and strategy {sum}". Under
both sums, small: "Replies count half."

**Style gap**

| When                                       | Wording                                                                                                                                                                 |
|--------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| The called team is behind                  | "{other} leads by {gap} on content and strategy. For {called} to win, your style scores must put {called} more than {gap} ahead of {other}."                            |
| The teams are level                        | "{prop} and {opp} are level on content and strategy. For {called} to win, your style scores must put {called} ahead of {other}."                                        |
| Both cases: the tick                       | "My style scores cover this."                                                                                                                                           |
| A score or the call changed after the tick | "You changed a score or the call. Tick again if your style scores still cover the gap."                                                                                 |
| The gap is 28 or more                      | "{other} leads by {gap} on content and strategy. Style can move a team by at most 28 points, so no style scores can cover this. Change the call or a score to approve." |

**Changed call**

"You changed the call to {called}. The decision text argued for {other},
so it has been cleared. Write a new decision. The AI's version is beside
the box."

Under Approve, while the box is empty: "Write a decision to approve."

**Save failed**

"This didn't save. What you typed is still here. Try again."

**Reject confirm**

"Reject this draft? Its audio will be deleted. The round still counts
towards your plan." Buttons: "Reject" · "Keep it"

**Answers from the decision workflow**

| Answer                    | Message                                                                                       |
|---------------------------|-----------------------------------------------------------------------------------------------|
| 409 wrong_status          | "This round can't do that now. Refresh the page to see where it is."                          |
| 409 style_gap_unconfirmed | "{called} isn't ahead on content and strategy. Tick "My style scores cover this" to approve." |
| 409 style_gap_impossible  | "The gap is 28 or more, so no style scores can cover it. Change the call or a score."         |
| 409 decision_missing      | "The decision text is empty. Write a decision to approve."                                    |
| 401                       | "You're signed out. Sign in and try again. Your edits are saved."                             |
| 403                       | "This round belongs to another account."                                                      |
| 500                       | "Something on our side didn't work. Nothing is lost. Try again."                              |

## PDF, Your rounds, Delete and empty pages

**PDF**

- The line above each speaker's scores: "Content and strategy only.
  Style is your coach's."

- On the PDF button before approval: "Approve the round to download its
  PDF."

**Your rounds (/rounds)**

- Plan meter: "{used} of {limit} used, back on {resets_on}."

- Upgrade button: "Upgrade to Coach"

- Upgrade confirm: "Move to the Coach plan: 12 rounds a month. This is
  test mode, so no payment is taken." Buttons: "Upgrade" · "Not now"

- After upgrading: "You're on the Coach plan."

- A deleted round's status: "Deleted"

**Delete confirm**

"Delete this round? This removes its motion, team and speaker names,
transcripts, scores, feedback and decision, and its audio if we still
have it. You can't download its PDF again, but any PDF you already
downloaded stays on your device. This can't be undone, and the round
still counts towards your plan."

Buttons: "Delete for good" · "Keep it"

**Empty pages**

| Page                                        | Wording                                                                                             |
|---------------------------------------------|-----------------------------------------------------------------------------------------------------|
| Your rounds, no rounds yet                  | "No rounds yet. Start a new round, or use our short debate to try Debrief." Button: "New round"     |
| Review page, nothing in Check me here       | "Nothing flagged for you to check."                                                                 |
| Admin, no coaches that month                | "No coaches signed up in {month}."                                                                  |
| Admin, no costs that month                  | "No costs in {month}."                                                                              |
| Admin, no failed or refused runs that month | "No failed or refused runs in {month}."                                                             |
| Admin, opened by anyone but the owner       | "Page not found."                                                                                   |
