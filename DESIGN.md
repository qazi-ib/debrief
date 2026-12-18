# Design: Debrief

Qazi approved this look on 17 Dec 2026. On 18 Dec 2026 he removed the board frame from every page for good (see The page, piece by piece). It decides how every page looks. CLAUDE.md still wins on what a page does and says. Change this file only on purpose, after Qazi agrees.

Every page on the site now uses this look. The homepage is the room itself: the first screen, then full-screen photos as you scroll. Every other page is brought up to it: edge to edge on a still photo of the room, with no frame, no wooden sides, no board box and no brown bars. The classes and pieces to build with are listed under Code.

## The idea

The site is the debate room. The homepage is the front door: the photo of the room. Every page after it is a quiet photo of a corner of the same room, softly out of focus and darkened, that stays still while the page scrolls over it. Big calm chalk-white headings sit on the photo with a soft dark shade. You work on solid dark panels; anything long to read is on straight white paper. Mustard cork and teal felt sheets hold short lists and papers. Nothing is framed.

Feeling: academic, classy, fun. An elite private school. Earthy, with life and texture.

Never: cream or beige, purple gradients, or anything that looks AI-made. That means no glow, sunbeams, floating particles, glass cards, gradient text or sparkle icons.

## Colours

Taken from the room photo. Tokens live in `app/globals.css` as `--lk-*` (see Code, below).

| Name | Hex | Job |
|---|---|---|
| Walnut | `#2A1C13` | Homepage only (its first screen's ground). Lighter steps `#3A281B`, `#4A3524`. Never a frame, bar or footer band |
| Panel | `#14181A` | The dark panel forms, states and the phone menu sit on (the homepage's menu panel), with a white hairline at 18% |
| Ground | `#111412` | Under the photos, before they load |
| School green | `#24332A` | Spare surface |
| Blackboard | `#1B1F1C` | The waiting screen's stage and the verdict reveal |
| Mustard | `#C8902E` | Cork sheets, the "Sample" tag, "Why it tipped" lead-ins |
| Teal | `#1F5A50` | Felt sheets |
| Brass | `#B08D4C` | Hairlines, pins, underlines. Light brass `#D2B27A` |
| Chalk | `#F4F5F2` | Text and lines on slate. Second chalk `#C3C9C4` |
| Paper | `#F4F5F2` | Pinned papers and cards. Clean white, never cream |
| Ink | `#1B1F1C` | Text on paper and cork. Second ink `#444C46` |

## Prop and Opp

- Prop is blue and always on the left. Opp is red and always on the right. Blue is used for nothing but Prop, red for nothing but Opp.
- Always a label as well as the colour: "Prop", "Opp", or the code (P2, O1).
- On paper: Prop `#1F3F7A`, Opp `#A63A24`. On slate: Prop `#9DBCF2`, Opp `#F2A391`.
- On mustard cork, team colours are too weak for text. Write the label in ink and put a 3 px team-colour rule under it.
- On a phone, short things (speech tags) keep Prop left and Opp right. Two long cases stack, Prop first, below 48rem.

## Warnings and errors

Amber, never mustard, and always with a triangle icon and words. On slate: text `#F3BF5A`. On paper: text `#8A5300` with a `#C98A1B` edge. The field with the problem gets an amber border. Say what happened and what to do (use WORDING.md).

## Type

- **Bungee Hairline** (`@fontsource/bungee-hairline`): capitals only, very thin. Use it at 40 px or more, for a few words only, thickened with `-webkit-text-stroke: 0.024em`. Where it goes: the DEBRIEF wordmark and the verdict. Never put it on a busy or bright part of a photo without a dark shadow behind it.
- **Cormorant Garamond** (`@fontsource/cormorant-garamond`): 700 for every other heading, 600 for reading text at 20 px. Labels and buttons are 18 px or more.
- **Inter** (`@fontsource/inter`, 800, capitals only): only for the moving letters of the waiting screen (see Motion), chosen by Qazi to match the original field. Nowhere else.
- Numbers: `lining-nums tabular-nums`.
- Long reading (decision, feedback, dissent) is at most 65 characters a line, at line height 1.65, on straight paper.
- Urdu: Noto Nastaliq Urdu, right to left, generous line height (ask Qazi for the file if it's not on npm).

## The page, piece by piece

**The board frame is gone for good.** No walnut frame, no wooden sides, no slate board box, no chalk ledge, no walnut bar and no walnut footer band, on any page. Don't bring them back.

- **The page:** runs edge to edge, like the homepage. What's on it is capped for reading (72rem wide, 48rem for reading pages, 34rem for forms) and centred, with generous space round it. Code: `components/ui/Board.tsx` (the name stayed).
- **The photo behind it** (`components/Backdrop`): one still photo of the room fills the screen behind every page but the homepage, and stays still while the page scrolls over it (a fixed layer, never `background-attachment: fixed`, which breaks on iPhones). It is picked by the page's address, so pages don't choose it:

  | Page | Photo |
  |---|---|
  | New round | the aisle between the blue and red chairs (`reasoning`) |
  | Your rounds | the judge's desk (`desk`) |
  | The round page, the cuts page, the review page | the blackboard (the walk's last frame). While a round is transcribing or judging, the waiting screen's word field covers it, as before |
  | Coach | the evening room (`evening`) |
  | News, Drills, Pricing, Privacy, Sign in, Sign up, Admin, Sample, any other page | the room (wide on laptops, tall on phones) |

  The blur and a base darkening are baked into small files (`public/room/bd/`, made by `media/make-backdrops.py`; about 10 KB a page), never a live blur filter. Laptops get a wide crop, phones and anything narrower than 9:10 a tall one. A plain dark layer sits on top: 45% for most pages, 62% under busy ones (the review page, Admin), plus a soft dark fade from the top behind the menu. The blackboard is nearly black already, so it is lifted when baked and gets a lighter layer (15%, 32% under the review page), so its chalk marks show as on the homepage's blackboard stop. Every line of text straight on a photo passes 4.5:1.
- **On the photo:** headings and short lines only, in chalk, with a soft dark shade behind the letters (like DEBRIEF on the homepage).
- **Dark panel** (`.panel`, `#14181A`, a white hairline, 10 px corners, a soft shadow): every form (New round, Sign in, Sign up), the cuts page's timeline, the news list, empty states, warnings and notes. Solid, never glass. A form on the photo gets the panel by itself, even if the page doesn't ask for it.
- **Paper:** anything over two sentences, and all long reading (the decision, the feedback, the dissent, the two cases). Straight white paper with a soft shadow. No pins any more. Cases get a 6 px team-colour top edge.
- **Straight or tilted:** long reading is always straight. Only small tags and short notes may tilt, by 1.5° or less: the speech tags and the "Sample" tag. On the homepage only, the eight small sheets fan out by up to 24° (they hold just a speech tag), and the two plan cards rest at 0.6° and 0.5° and tilt up to 6° under a mouse (homepage and /pricing).
- **Cork sheet** (mustard, 6 px corners, no border): lists of short items, such as the speakers.
- **Felt sheet** (teal, 6 px corners, no border): holds a long-reading paper, such as feedback.
- Never tilt a field, a button or anything you type into.

## Parts

- **Menu (signed in):** like the homepage's. No bar, no background, no border: it floats over the photo, with only the photo's soft top fade behind it and a soft shadow on the letters. DEBRIEF in Bungee Hairline (34 px, 26 px on phones) on the left, linking home. On the right, in the homepage's Cormorant 21 px and its spacing: New round, Your rounds, Coach, News, Drills, Admin for the owner only (`rpc('is_owner')`), Sign out. The current page has a chalk underline: a slightly uneven hand-drawn white line under the word, about 2 px thick, the width of the word, and the word in bold. When you change page the line draws on from left to right (260 ms); with reduced motion it simply appears. Hovering another link shows a faint thin underline. News and Drills stay behind one switch, `NEWS_AND_DRILLS_LIVE` in `components/Menu.tsx`.
  - **Phones and narrow tablets (under 60rem):** only DEBRIEF and "Menu" at the top right. Menu opens a dark panel under it (`#14181A`, thin white border, 10 px corners), with every link and Sign out, each 48 px tall, the current page with the same chalk underline and the same faint hover line. It works before the script loads, and closes with Escape, a tap outside or a link (`components/MenuPanel.tsx`). There is no bar along the bottom any more.
  - Menu words never wrap onto a second line at any width.
- **Menu (visitors):** the same, on every page but the homepage. On the right: Pricing, Sample debate, Sign in, and "Sign up free" in a thin white outline. Under 48rem only "Menu" and "Sign up free" show, as on the homepage.
- **Footer:** just two small links, Pricing and Privacy, on the photo. No band.
- **Speech tag:** "3 · P2 · Ayesha" on a white index card with a 4 px team-colour top edge, team-colour text, and a brass pin where a page asks for one. The dots stay, as CLAUDE.md says.
- **Verdict:** "Proposition wins" in Bungee Hairline, the winner's light colour, 40 to 88 px, with a chalk underline. On phones (below 48rem) the chalk is a little thicker: stroke 0.045em instead of 0.024em. It has its own reveal (see Motion).
- **Confidence:** "Confidence", then High, Medium and Low in a row, in chalk. The right one is ringed with a chalk oval and in bold; the other two are in second chalk. Screen readers hear "Confidence: medium".
- **Clash board:** the title as a chalk heading, then Prop's case on paper on the left, Opp's on the right, and the result between them: a chalk "v", a chalk arrow from the middle towards the side that took it, then "Won by" and the margin. The arrow's length is the margin: close is short, clear is longer, dominant reaches the winner's paper. A chalk ring goes round the winning paper. Why it tipped and the quotes follow in chalk under them. On phones (below 48rem) it stacks: Prop's paper first and kept to the left, the result in the middle with the arrow pointing up or down at the winner, then Opp's paper kept to the right. It comes alive as you scroll (see Motion). Code: `ClashBoard.tsx` and `review.css` in the review page's folder.
- **Main button:** chalk-white fill, ink text, 4 px corners, 48 px tall. One per screen. Its words say what it does. On paper it flips: ink fill, paper text. When it can't be used yet it becomes an outline in second chalk, never a grey block.
- **Quiet button:** transparent, chalk text, a 1.5 px chalk outline, same size.
- **Danger button** (Delete, Cancel round): the quiet button with a dashed outline. Never red, because red belongs to Opp. The confirm box and its words do the warning.
- **Choices** (radio buttons): each choice is a chalk word; the chosen one is ringed with a chalk oval and bold, like Confidence.
- **Field:** a near-black fill (`#0D100E`), a 1.5 px chalk border at half strength (full on hover), chalk text, a mustard caret. Text boxes grow with what's typed and stay within about 65 characters a line.
- **Focus:** an amber ring (`#F3BF5A`) on dark, a teal ring (`#1F5A50`) on paper. It shows instantly, never fades in.
- **"Sample":** a small mustard tag with ink text, on any made-up debate.
- **Empty, loading, error:** every page has all three, on its photo. Empty: a chalk note on the dark panel saying what belongs here, plus one main button. Loading: faint chalk lines on the photo in the shape of what's coming, with "Loading…" after 2 seconds. Error: the amber warning on the dark panel (amber edge, triangle icon and words), plus what to do next.

## Homepage first screen

Built exactly from Qazi's two approved pictures: laptop (1344 × 756) and phone (375 × 812). It lives in `components/Room` (`Room.tsx`, `RoomMenu.tsx`, `Room.css`), and the homepage (`app/page.tsx`) shows it at the top, with the scroll story below it (see Homepage scroll).

The photo fills the whole screen, edge to edge and top to bottom, on every size (laptops, phones, wide screens), centred, with the sides or top cropped. There is no dark strip under it. The site serves small versions with the blur already in them (no live blur): 3 px at the photo's own width, scaled with it, so about 1.6 px on a 375 px phone. No pale edges.

Everything on the photo is placed in the photo's own pixels, so it stays on the blackboard at every size.

### Wide screens (laptops, tablets on their side)

- **Photo:** `public/room/wide.png` (1344 × 756), shown 1.25% larger than its frame, as in the picture.
- DEBRIEF in white Bungee Hairline, font size 124, stroke 3. The letters run x 395 to 955 and y 163 to 234.
- A dark ellipse behind it: centre (672, 200), 400 × 120 each way, `#090C0A` at 75%, fading out.
- A soft darkening across the top 300 px, stronger behind the menu.
- The button "Click to upload your debate": `#14181A` at 88%, a thin white border, 10 px corners, its middle at y 540.
- **Menu:** top right. Pricing, Sample debate, Sign in, and "Sign up free" in a thin white outline.
- **At the bottom of the photo:** small (20 px), centred, white on a soft dark shade that fades upward: "For World Schools debate coaches." Nothing else.

### Phones and any tall, narrow screen (narrower than 9:10)

- **Photo:** `public/room/tall.png` (756 × 1344), shown 2% larger than its frame. 9:10 is where both photos would lose the same amount, so the switch is invisible.
- DEBRIEF across the blackboard, centred at y 617. On a 375 px phone it is 68 px with a 1.8 px stroke, about 305 px wide. It never touches the window on the right (about 10 photo px clear at every size).
- Its dark ellipse is wider: 1000 × 370, centred at y 617, same colour and fade.
- The top darkening reaches 440 px down and is a little stronger.
- The button is centred at y 880 in the photo, about 275 × 60 px on a 375 phone.
- **Menu:** top right, only "Menu" and "Sign up free". Menu opens a dark panel (`#14181A`, thin white border, 10 px corners) under it, lined up with Sign up free, holding Pricing, Sample debate and Sign in, each 48 px tall. It works before the page's script loads, and closes with Escape, a tap outside or a link.
- **At the bottom of the photo:** small (16 px), left-aligned, white on the same soft shade: "For World Schools debate coaches." Nothing else.

Nothing else on this screen.

## Homepage scroll

The homepage is more scrolling and much less text: each stop is one full-screen photo and one short line. Classy, calm, real. No glow, sunbeams, particles, glass or gradient text. **The homepage never uses the board frame or the walnut box: photos go edge to edge.** It lives in `components/home` (`Story.tsx`, `Opening.tsx`, `frames.ts`, `words.ts`, `Wave.tsx`) and `app/home.css`, with two pieces in `components/fx`: `TextEmerge.tsx` (from Originkit) and `TiltCard.tsx` (from 21st.dev).

**The opening** (under 3 s, once per visit, tap, key or scroll skips it). A dark screen close on the blackboard; DEBRIEF is chalked on letter by letter; the camera pulls back down the aisle (the walk frames played backwards) while DEBRIEF shrinks with the board into its place on the first screen; then the photo softens and the button and menu fade in. It lands exactly on the first screen. On phones it zooms out of `tall.png`'s blackboard instead. If the frames aren't ready 1.5 s after the page starts, it is skipped. It never runs for a signed-in coach (they go to Your rounds), with reduced motion, or when the page opens scrolled.

**The stops**, in order:

1. The first screen, with "For World Schools debate coaches." at the bottom of the photo.
2. The walk: the camera glides down the aisle as you scroll. "Upload a debate." appears only once the walk has begun. One chalk-white sound wave splits into 8: 1, 3, 5 and 8 go to the Prop side on the left, 2, 4, 6 and 7 to the Opp side on the right, each with its label.
3. The blackboard fills the screen. "Get the decision." "Proposition wins" is chalked on and underlined, tagged "Sample".
4. `reasoning.png`. "The reasoning." Two white sheets slide in, Prop from the left and Opp from the right (team colour on top, label in words), one line each from the Sample debate. A chalk ring closes round the stronger one.
5. `desk.png`. "Feedback for every speaker." Eight small sheets fan out, each with its speech tag (on phones, two rows of 4: Prop in front, Opp behind). Speech 4 · O2 lifts towards you with one line of feedback, tagged "Sample".
6. The same desk. The Free and Coach cards drop onto it, one after the other (see Plan cards), and under them "Test mode for now. No payment is taken."
7. `evening.png`. "You make the final call." One button, "Sign up free", then the footer.

**One continuous shot.** The first screen and the walk are one picture that never leaves the screen; there is no repeat of the room and no strip between them. The first bit of scrolling clears the first screen, all at once:

- DEBRIEF's letters drift slightly apart and fade like chalk wiped off, left to right.
- The button, the menu and the bottom line fade and sink a little (about 18 px). Once faded they can't be clicked or tabbed to.
- The photo comes into focus. This is a cross-fade from the blurred photo to a sharp one underneath, never a live blur.

When it is sharp, the same scroll carries straight on into the walk. On wide screens the sharp picture is the walk's first frame, shown at the same 1.25% enlargement as the canvas, so the hand-off has no jump, flash, size or colour change. On phones the sharp picture is `tall.png` without the blur, and it fades softly into the walk frames as the walk starts. Scrolling back up plays it all in reverse and ends on the first screen. Without motion (reduced motion, a short screen or scripting off) the first screen is the still version: blurred photo, everything in place.

**The top links.** After the first screen there is no full menu: only DEBRIEF on the left (home) and "Sign up free" in a thin white outline on the right, sitting on the photo with no bar behind them (a soft shadow on the letters keeps them readable). They slide away while you scroll down and come back when you scroll up; with reduced motion they fade instead. They appear only after the room's menu has faded away, and hide at once if you scroll back to where it returns. Without scripting the top links never show.

**How it moves.** gsap with ScrollTrigger, nothing else. Each scene is tall, and its photo stays put with `position: sticky` while its moment plays from the scroll position (scrubbed), then the next scene takes over. Nothing pins, traps or changes the speed of the scroll. The big lines appear with Text Emerge when their stop arrives: word by word from the middle, from 92% size, a slow fade, no blur, and a soft dark shade behind them that comes with them. They go back if you scroll back above them.

**The walk** is 96 still frames of `walk.mp4` (webp, 1280 × 720, 3.3 MB) drawn on a canvas by scroll position, never the video itself. Phones get 64 frames cropped to the middle (540 × 720, 0.9 MB). They load after the text and the first photo, last frame and every 8th first. The originals live in `media/originals`, outside `public/`, so they are never served.

**Photos:** each comes as avif and webp at two widths (768 and 1280 or 1344), cropped from the middle on phones. The desk is different: it is shot from straight above, so phones and upright tablets get it turned on its side (`desk-tall`, 756 and 1134 wide) instead of a few hundred pixels of the wide picture blown up, and laptops get 1344 and 2016 wide, saved at high quality.

## Plan cards

The same two cards on the homepage desk and on /pricing (`components/plans`). The words, prices and buttons are the ones in WORDING.md.

- **Free** is an old paper debate ticket: white paper, a thin ink border inside, the right edge torn along its perforation (a row of half holes). Its button is the ink one.
- **Coach** is a private club membership card: deep school green (`--lk-green-deep`, `#193D2C`), a fine brass border inside a darker brass edge, 8 px corners, chalk-white words. It is a little bigger, lies on top and casts a longer shadow, so it is clearly the special one. Its button is solid brass with dark words.
- The right half of each holds its number of rounds, huge, in Bungee Hairline (2 and 12), and under it that many tally marks, in fours with a stroke through them. The number is hidden from screen readers: the words already say it.
- **Landing:** they drop one after the other with a little weight (a fall, a 3 px settle), a tiny turn as they come down, and the shadow tightening from big and faint to close and dark. Once a card has landed its marks are drawn one by one. On the homepage this follows the scroll; on /pricing it plays once when the cards come into view. With reduced motion or no scripting the cards lie in place, marks drawn.
- Shadows are real ones lying on the desk (they stay put while a card tilts): no glow, no shine, no gradients on the cards. The hover tilt stays (up to 6°, mouse only).
- Side by side from 64rem; below that one above the other, Free first, both fully on screen on a 375 × 667 phone.
- **/pricing** shows only the two cards and "Test mode for now. No payment is taken." Every other fact sits behind two things you tap to open (`<details>`, so they work before scripts load): "Every round includes" and "How rounds are counted". Each is a chalk line with its words and a chalk chevron that turns when open.

**Without motion.** With reduced motion, a short screen, or scripting off: no opening, nothing sticks, and each stop is one still photo with its line and its pieces already in place. Everything is real text in reading order, so screen readers read the page top to bottom, and anything you can tab to brings its stop into view.

## Motion

**Everyday parts** (buttons, cards, menus, text): move only `transform` and `opacity` (and `clip-path`). Times: 120 ms for a press, 220 ms for a hover, 420 ms for a panel. Ease out. No bounce, no loops, no parallax.

**Big moments** are allowed and wanted. They may loop, follow the mouse or the scroll, and move more than transform and opacity:

- **The homepage room:** the opening and the scroll story (see Homepage scroll).
- **Every page opening** (see below).
- **The waiting screen:** a field of moving debate words while a round is written out or judged.
- **The verdict reveal**, and **the clash board** coming alive as you scroll.
- **The drills motion wheel.**

Every big moment:

- is smooth on an ordinary phone;
- stops when the tab is hidden;
- is a still picture with reduced motion on;
- loads after the text and never stops anyone using the page.

**Every page but the homepage** (`components/Backdrop`), all under a second and never in the way of a tap:

- When a page opens, its photo comes softly into focus: a tiny out-of-focus copy shows first and the photo fades in over it from 3.5% larger (0.9 s). A cross-fade, never a live blur. Moving to a page with another photo cross-fades the two.
- The big heading appears with the homepage's Text Emerge: word by word from the middle, from 92% size, a slow fade, no blur, under a second, once each time the page opens. A copy of the words plays over the real heading, which stays real text throughout.
- Cards, papers and panels further down rise in gently (24 px, 0.7 s) as you scroll to them. What is already on screen doesn't move.
- The verdict reveal, the clash board, the plan cards and the waiting screen keep their own movement and are left alone.
- With reduced motion: none of it, just the still photo. Without scripting: everything simply there.

**The verdict reveal** ("the two sheets", approved by Qazi on 18 Dec 2026): the first time a coach opens a judged round, the screen becomes the board. Two white sheets slide in, Prop's from the left and Opp's from the right, each with its label and team name. They hold still for a moment. Then the losing sheet slides back out its own side, the winning sheet moves to the middle, and "Proposition wins" (or "Opposition wins") is chalked on above it in the winner's light colour, word by word, then underlined. The sheet and words fade, then the slate, and the page is there. Under 3 s in all (0.5 s in, 0.6 s still, 0.4 s out, 0.5 s to the middle, the words and the line, then 0.35 s of fading). It plays once per round in each browser, and a tap, a key, the mouse wheel or hiding the tab skips straight to the end. The verdict is real text on the page from the start; the show plays over it and is hidden from screen readers. With reduced motion there is no show: the verdict on the page fades in (0.3 s). Code: `Verdict.tsx` in the review page's folder, with gsap.

**The clash board:** each clash's papers slide in from their own sides once, when it comes up the screen (0.5 s), and the result fades in. The chalk follows the scroll, not a clock: as the clash moves from the bottom of the screen to the middle, the arrow is drawn towards the winner, then the ring closes round the winning paper, and both are finished when the clash reaches the middle (or the end of the page, for the last one). Scrolling back up undraws them. With reduced motion each clash simply fades in (0.3 s) with the arrow and ring already drawn. Without scripts everything is in place.

**The waiting screen** (the "type slab field", approved by Qazi on 18 Dec 2026, made full screen the same day): while a round is really transcribing or judging, the round page opens on a field of thick chalk letters that fills the whole screen under the menu, edge to edge, with no frame, on the dark blackboard with a soft dark edge all round. The letters are heavy Inter 800 capitals, widely spaced one to a cell like the original, and spell several debate words at once, row by row (analysis, rebuttal, burdens, weighing, argument, case, framing, clash, mechanism, impact, principle, POI, stance, trade-off, tipping point, deliberating, judging, reply). The sheet bulges towards you around the middle, so the letters are big there and small and faint at the edges; the bulge drifts slowly (it follows the mouse on a laptop). Prop's light blue lights the left half of the letters and Opp's light red the right half, clearly, with plain chalk white down the middle and a faint glow of each colour on the board behind. Every 4.5 s a wipe runs left to right (1.6 s) and each letter flips, like a split-flap board, to a new mix of words. A soft dark fade rises from the bottom edge, so the sphere flows down into the dark, and that dark carries on below the stage and thins out over the blackboard photo, so the sphere and the rest of the page are one surface with no edge or band. On its darkest part, at the bottom of the screen, sits the plain status, centred, in Cormorant Garamond 700 ("Judging the round", "Writing out the 8 speeches", "Writing out the recording", "Finding the 8 speeches in the recording"), then "You can close this page and come back from Your rounds." in a smaller line, then "Stop the moving words", which turns the field into a still picture and is remembered in the browser. A small chevron under it shows there is more below: the heading and motion, the steps, the count and speech tags of an 8-file round, and Last change, all as before. It claims nothing about progress: no percentage, no step it can't know. On this screen the menu floats over the letters, with a soft dark fade behind it, and the field starts at the top of the screen. It is never shown at cuts_ready, or once the 10- or 25-minute rule fires (the failure screen takes over). Phones get fewer, simpler letters (about 14 rows instead of 17). It loads after the text and fades in, stops when the tab is hidden or it is scrolled away, is hidden from screen readers (they hear only the status), and is a still picture with reduced motion. Without WebGL2 the stage is plain blackboard with the status on it. Code: `components/fx/WaitingWords.tsx`, `components/fx/waiting.css` and `components/fx/TypeSlabField.tsx` (from Originkit).

**The sliding blackboard.** Tapping a menu link slides the next page's content in like a school's sliding blackboard: from the right when its link is further right in the menu than the page you're on, from the left when it's further left. The old content slides out the other way, side by side with it. 360 ms, transform only. The menu stays still on top; the photo behind cross-fades and the footer changes at once. It uses React's `ViewTransition` in `components/ui/Board.tsx`, with the direction set by the menus through `components/pageSlide.ts` and the CSS under "The sliding blackboard" in `globals.css`. Any other move (a button, the footer, a refresh, the browser's Back) simply changes the page, with no fade. So does a browser without view transitions, and anyone with reduced motion. Taps go straight through while it moves.

With reduced motion, everything is still, except the verdict and the clash board, which use a plain fade. Tag tilts are not motion and stay.

## Layout

- Phone first, at 375 px, then laptop.
- The page is a 12-column grid at 64rem and wider, inside a container of at most 1440 px. Below that it is one column.
- Body text is 20 px, never under 16 px.

## Code

- The tokens are in `app/globals.css`, on `:root`, all prefixed `--lk-`. Keep the prefix and keep the `@source not` lines. The fonts are imported once, in `app/layout.tsx`.
- Pages read a few context colours, not the raw tokens: `--fg`, `--fg-2`, `--prop`, `--opp`, `--focus`, `--warn-text`. On the slate they are chalk colours; inside `.card`, `.paper` and `.cork` they switch to ink colours on their own. Tailwind names for them: `text-fg`, `text-fg-2`, `text-prop`, `text-opp`, `text-warn`, `border-rule`.
- The first screen is `components/Room/Room.tsx`. Use it as it is; don't copy its parts into a page.

### Classes anyone can use (in `app/globals.css`)

| Class | What it is |
|---|---|
| `.btn` + `.btn-primary` | The main button. One per screen |
| `.btn` + `.btn-secondary` | The quiet button. `.btn` alone is the same |
| `.btn` + `.btn-danger` | Delete, Cancel. Dashed outline, never red |
| `.btn-wrap` | Lets a long button label (a team name) wrap |
| `.link` | Text link with a brass underline |
| `.field` | Text box, text area or select. `aria-invalid="true"` turns its edge amber |
| `.file` | A file picker |
| `.label`, `.hint` | A field's label (18 px, bold) and the small line under it (16 px) |
| `.choice` | A radio or tick-box choice drawn as a chalk word |
| `.card` | A white index card with a soft shadow. `.card-flat` is the same now (the pins went with the frame) |
| `.paper` | Long reading: straight white paper, 65 characters a line, line height 1.65 |
| `.cork`, `.felt` | Mustard cork sheet for short lists; teal felt sheet to hold a paper |
| `.panel` | The solid dark panel for forms, states and work areas. Forms on the photo get it by themselves |
| `.side-prop`, `.side-opp` | Colours text in that team's colour, right for slate, paper or cork. Always with a label |
| `.warn-box`, `.warn` | The amber warning box, and amber warning text. Use the `Warning` piece below, which adds the icon |
| `.note-box` | A plain chalk note that isn't a warning |
| `.sample-tag` | The mustard "Sample" tag |
| `.page-title`, `.section-title`, `.item-title`, `.lead` | Heading sizes 44, 36, 26 px and the 22 px opening line |
| `.table` | A table with tabular figures |
| `.skeleton`, `.skeleton-line`, `.skeleton-block` | Loading shapes. Use the `Loading` piece below |

### Pieces (in `components/ui`)

- `Board`: the page itself, edge to edge over the photo, no frame. `width="wide" | "read" | "narrow"`.
- `Backdrop` (`components/Backdrop`, in the root layout): the photo behind every page but the homepage, picked by address, and `PageMotion`, the page-opening movement. Pages never choose their own photo.
- `TeamName`: "Prop" or "Opp" as a small label, then the team's name, both in the team colour.
- `SpeechTag`: "3 · P2 · Ayesha" on an index card in its side's colour. `pinned` adds the pin, `inline` makes it sit in a line of text.
- `Confidence`: High, Medium, Low with the right one ringed.
- `Stage`: Prop's side on the left facing Opp's side on the right; `versus` puts a "v" between; stacks Prop first under 48rem unless `stack={false}`.
- `EmptyState`: the chalk note for an empty page, with one button.
- `Warning`: the amber box with its icon, a title and what to do.
- `Loading`: the faint chalk shapes, with "Loading…" after 2 seconds.
- The menus are `components/Menu.tsx` (signed in) and `components/PublicMenu.tsx` (visitors), with `components/MenuPanel.tsx` for the phone's Menu panel.
- Fonts come from @fontsource only. Pictures are made ahead of time; there are no live blur filters.
- Hallmark exceptions, on purpose: speech tags keep their dots (CLAUDE.md). On the homepage, the menu spacing and the button size come from Qazi's pictures, not the spacing scale.
