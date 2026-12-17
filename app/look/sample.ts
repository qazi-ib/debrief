// The made-up debate the /look pages show. Every page labels it "Sample".
// Nothing here is a real round, a real school or a real speaker.

export type Side = "prop" | "opp";

export type SpeechTag = { position: number; code: string; name: string; side: Side };

export const SAMPLE = {
  motion: "This House would make voting compulsory.",
  propTeam: "Indus",
  oppTeam: "Chenab",
  call: "prop" as Side,
  confidence: "medium" as "high" | "medium" | "low",
  clash: {
    title: "Does a forced vote make a better-informed vote?",
    propCase:
      "When everyone must vote, parties have to speak to the whole country, not just their loyal base. Prop showed that campaigns then argue about policy, so voters hear more of it.",
    oppCase:
      "A forced voter who knows nothing still picks someone. Opp argued this adds noise, not knowledge, and rewards the loudest slogan on the day.",
    winner: "prop" as Side,
    margin: "close",
    tippingPoint:
      "Opp never answered Prop's point that parties change their message when every voter counts.",
  },
  speeches: [
    { position: 1, code: "P1", name: "Ayesha", side: "prop" },
    { position: 2, code: "O1", name: "Bilal", side: "opp" },
    { position: 3, code: "P2", name: "Hamza", side: "prop" },
    { position: 4, code: "O2", name: "Zainab", side: "opp" },
    { position: 5, code: "P3", name: "Sara", side: "prop" },
    { position: 6, code: "O3", name: "Omar", side: "opp" },
    { position: 7, code: "OR", name: "Bilal", side: "opp" },
    { position: 8, code: "PR", name: "Ayesha", side: "prop" },
  ] as SpeechTag[],
  feedbackFor: { position: 3, code: "P2", name: "Hamza" },
  feedback:
    "Hamza, your answer to Opp's “uninformed voter” point turned the round. You showed that parties change what they say when every vote counts, and Opp never came back to it. Next time, say that link in one line before your example, so the judge hears the claim before the story. Your second half went quiet: you defended your own case but stopped attacking theirs. Keep one minute for rebuttal and use it.",
};

export const tagText = (t: SpeechTag) => `${t.position} · ${t.code} · ${t.name}`;

export const propTags = SAMPLE.speeches.filter((s) => s.side === "prop");
export const oppTags = SAMPLE.speeches.filter((s) => s.side === "opp");

// The menu a signed-in coach sees.
export const COACH_MENU = [
  { href: "/rounds", label: "Your rounds", current: true },
  { href: "/new", label: "New round" },
  { href: "/drills", label: "Drills" },
  { href: "/news", label: "News" },
];
