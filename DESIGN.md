# Design: Debrief

Qazi approved this look on 17 Dec 2026. It decides how every page looks. CLAUDE.md still wins on what a page does and says. Change this file only on purpose, after Qazi agrees.

Working examples you can open: `/look/home` (the homepage's first screen) and `/look/board` (every other page). `/look/desk` was the other proposal. It is **not** the look; use nothing from it.

## The idea

The site is the debate room. The homepage is the front door: the photo of the room. Every page after that is the blackboard. You work on dark slate, with chalk-white headings and lines. Mustard cork boards and teal felt boards hold things pinned up. Anything long to read is on white paper pinned to the board. Walnut frames everything, with brass trim.

Feeling: academic, classy, fun. An elite private school. Earthy, with life and texture.

Never: cream or beige, purple gradients, or anything that looks AI-made. That means no glow, sunbeams, floating particles, glass cards, gradient text or sparkle icons.

## Colours

Taken from the room photo. Tokens live in `app/look/look.css` as `--lk-*` (see Code, below).

| Name | Hex | Job |
|---|---|---|
| Walnut | `#2A1C13` | Page ground, frames. Lighter steps `#3A281B`, `#4A3524` |
| School green | `#24332A` | Spare surface |
| Blackboard | `#1B1F1C` | The board, under the slate photo texture |
| Mustard | `#C8902E` | Cork boards, the "Sample" tag, "Why it tipped" lead-ins |
| Teal | `#1F5A50` | Felt boards |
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
- Numbers: `lining-nums tabular-nums`.
- Long reading (decision, feedback, dissent) is at most 65 characters a line, at line height 1.65, on paper.
- Urdu: Noto Nastaliq Urdu, right to left, generous line height (ask Qazi for the file if it's not on npm).

## The board, piece by piece

- **Page ground:** walnut.
- **The board:** `public/room/slate.webp` (the real blackboard from the photo, enlarged) over blackboard colour. A 14 px walnut frame (8 px on phones) with a brass hairline inside it, and a walnut chalk ledge under it.
- **Chalk on slate:** headings, short notes, the verdict, forms.
- **Pinned paper:** anything over two sentences. White paper, a brass pin at the top, a tilt of 0.6° or less, a shadow with offset. Cases get a 6 px team-colour top edge.
- **Cork board** (mustard, 6 px walnut border): lists of short items, such as the speakers.
- **Felt board** (teal, 6 px walnut border): holds a long-reading paper, such as feedback.
- Never tilt a field, a button or anything you type into.

## Parts

- **Menu (signed in):** DEBRIEF in Bungee Hairline 40 px, chalk, on the left. Links in Cormorant 18 px, chalk. The current page is ringed with a chalk oval. "Sign out" is text with a brass underline, on the right. On a phone the links sit in one row under the mark and scroll sideways.
- **Speech tag:** "3 · P2 · Ayesha" on a white index card with a 4 px team-colour top edge, team-colour text and a brass pin. The dots stay, as CLAUDE.md says.
- **Verdict:** "Proposition wins" in Bungee Hairline, the winner's light colour, 40 to 88 px, with a chalk underline. Confidence in words under it. It has its own reveal (see Motion).
- **Clash:** the title as a chalk heading, then two papers facing each other, Prop left and Opp right, with a "v" between. Who took it, and why, in chalk under them.
- **Main button:** chalk-white fill, ink text, 4 px corners, 48 px tall. One per screen. Its words say what it does.
- **Quiet button:** transparent, chalk text, a 1.5 px chalk outline, same size.
- **Field:** dark slate fill, a 1.5 px chalk border, chalk text, a mustard caret.
- **Focus:** an amber ring (`#F3BF5A`) on dark, a teal ring (`#1F5A50`) on paper. It shows instantly, never fades in.
- **"Sample":** a small mustard tag with ink text, on any made-up debate.
- **Empty, loading, error:** every page has all three. Empty: a chalk note on the slate saying what belongs here, plus one main button. Loading: faint chalk lines in the shape of what's coming, with "Loading…" after 2 seconds. Error: the amber warning above, plus what to do next.

## Homepage first screen

Built exactly from Qazi's approved picture. `/look/home` is the reference.

- **Photo:** `public/room/wide.png` (the original, kept). The site serves small versions with a blur already in them: 3 px at 1344 wide, scaled with the width, with no pale edges. On phones (taller than 4:3) it serves a crop centred on the blackboard. The photo fills the width and 90% of the screen height, and shows 1.25% larger than its frame, as in the picture.
- **Placement** is in the photo's own pixels (1344 × 756), so things stay on the blackboard at every size:
  - DEBRIEF in white Bungee Hairline, font size 124, stroke 3. The letters run x 395 to 955 and y 163 to 234. On phones it fits the width with a 20 px margin.
  - A dark ellipse behind it: centre (672, 200), 400 × 120 each way, `#090C0A` at 75%, fading out.
  - A soft darkening across the top 300 px, stronger behind the menu.
  - The button "Click to upload your debate": `#14181A` at 88%, a thin white border, 10 px corners, its middle at y 540.
- **Menu:** top right, tied to the screen. Pricing, Sample debate, Sign in, and "Sign up free" in a thin white outline. On narrow phones, Sign in and Sign up free sit on the top row.
- **Under the photo:** the WORDING.md line for coaches, ending "Free for 2 rounds a month."
- Nothing else on this screen.

## Motion

- Move only `transform`, `opacity` and `clip-path`. Times: 120 ms for a press, 220 ms for a hover, 420 ms for a panel. Ease out. No bounce, no loops, no parallax.
- **The verdict reveal** is the one big moment. The words are chalked on left to right, word by word, then the underline is drawn, then the confidence fades in (about 2.5 s in all). It plays once per round, and a tap or a key press skips it. It runs only when scripting is on and the reader allows motion (`@media (scripting: enabled) and (prefers-reduced-motion: no-preference)`), so it never hides anything.
- With reduced motion, everything is still. Paper tilts are not motion and stay.

## Layout

- Phone first, at 375 px, then laptop.
- The board is a 12-column grid at 64rem and wider, inside a container of at most 1440 px. Below that it is one column.
- Body text is 20 px, never under 16 px.

## Code

- Today the tokens are in `app/look/look.css`, on `:root`, all prefixed `--lk-` so they can't touch the rest of the site. When the first real page moves to this look, move the tokens into `globals.css`, keep the prefix, and keep the `@source not` lines.
- Fonts come from @fontsource only. Pictures are made ahead of time; there are no live blur filters.
- Hallmark exceptions, on purpose: speech tags keep their dots (CLAUDE.md). On the homepage, the menu spacing and the button size come from Qazi's picture, not the spacing scale.
