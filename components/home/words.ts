// Every line on the homepage below the first screen, word for word from
// WORDING.md ("Landing page"). The debate lines are made up and always carry
// the "Sample" tag. No names, users or counts.

export const LINES = {
  upload: "Upload a debate.",
  decision: "Get the decision.",
  verdict: ["Proposition", "wins"],
  reasoning: "The reasoning.",
  feedback: "Feedback for every speaker.",
  plans: "Plans",
  final: "You make the final call.",
};

export const SAMPLE = {
  prop: "Prop showed the harm is happening now, and that their plan reaches it first.",
  opp: "Opp's best answer came in the reply, too late to weigh against it.",
  stronger: "The stronger case.",
  // The sheet that lifts in the feedback fan
  feedbackPosition: 4,
  feedback: "Answer Prop's main example first, then build your own.",
};

export const WAVE_LABEL =
  "One recording splits into the 8 speeches: 1, 3, 5 and 8 to Prop on the left, 2, 4, 6 and 7 to Opp on the right.";

export const PLANS = [
  {
    name: "Free",
    price: "Rs 0",
    per: "",
    rounds: "2 rounds a month",
    count: 2,
    button: "Sign up free",
    main: true,
  },
  {
    name: "Coach",
    price: "Rs 3,500",
    per: "a month",
    rounds: "12 rounds a month",
    count: 12,
    button: "Sign up, then upgrade",
    main: false,
  },
];

export const PLANS_NOTE = "Test mode for now. No payment is taken.";

export const SIGN_UP = "Sign up free";
