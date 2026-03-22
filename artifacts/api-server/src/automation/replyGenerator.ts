import { Tweet } from "./tweetFilter";

const REPLY_TEMPLATES = {
  churn: [
    "Churn is brutal. What does your offboarding flow look like? Often the exit survey reveals patterns that can be fixed upstream in onboarding.",
    "I've seen churn solved most effectively by mapping the exact moment users drop off. Have you done a session recording audit of churned users?",
    "Churn usually signals an expectation gap set in sales/marketing vs what the product delivers. Worth auditing that gap first.",
  ],
  onboarding: [
    "Onboarding is where most SaaS products leak value. What's your current time-to-value metric? That's usually the north star to fix first.",
    "The best onboarding doesn't teach features — it shows the user their first win as fast as possible. What's your 'aha moment'?",
    "Onboarding friction compounds. Have you mapped each step against drop-off? Even 1 unnecessary step can kill activation.",
  ],
  retention: [
    "Retention comes down to habit loops. What triggers bring users back? Email, notifications, or natural workflow integration?",
    "Great retention starts at activation. If users don't hit the 'aha moment' in session 1, they rarely return. Worth auditing that first.",
    "What's your D7 and D30 retention? That'll tell you if it's an activation problem or an engagement problem.",
  ],
  metrics: [
    "Metrics drop can be misleading without context. Are you looking at cohort-level data or aggregate? Cohorts reveal the actual story.",
    "Before fixing the metric, it's worth understanding if the drop is in a specific segment or universal. Makes the solution very different.",
    "That pattern often signals a product-market fit issue with a specific ICP. Have you segmented the drop by user type or acquisition channel?",
  ],
  general: [
    "This is a common challenge for early-stage founders. Happy to share what's worked — what's your current approach?",
    "Interesting problem. The answer really depends on your stage and ICP. What does your current customer base look like?",
    "Solving this well comes down to understanding the root cause vs symptoms. What data are you working with so far?",
    "I've seen different solutions work at different stages. What's your current ARR/user count roughly? That context changes the answer.",
    "This is a nuanced one. Would love to help think it through — DM me or share more context and I can give more specific advice.",
  ],
  founder: [
    "The founder journey is full of these moments. What's the core thing you're trying to validate right now?",
    "Building something real is hard — what's the biggest constraint holding you back currently?",
    "I've found that most 'product problems' are actually 'customer understanding problems'. What do your most engaged users say?",
  ],
};

function detectTweetCategory(content: string): keyof typeof REPLY_TEMPLATES {
  const lower = content.toLowerCase();
  if (lower.includes("churn") || lower.includes("losing users") || lower.includes("cancel")) return "churn";
  if (lower.includes("onboard") || lower.includes("activation") || lower.includes("new user")) return "onboarding";
  if (lower.includes("retention") || lower.includes("coming back") || lower.includes("sticky")) return "retention";
  if (lower.includes("metric") || lower.includes("dropped") || lower.includes("down") || lower.includes("decline")) return "metrics";
  if (lower.includes("founder") || lower.includes("building") || lower.includes("startup") || lower.includes("launch")) return "founder";
  return "general";
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateReply(tweet: Tweet): string {
  const category = detectTweetCategory(tweet.content);
  const templates = REPLY_TEMPLATES[category];
  return pickRandom(templates);
}

export function generateReplyWithContext(tweet: Tweet): string {
  const reply = generateReply(tweet);

  const variations = [
    reply,
    reply,
    reply + " (Happy to elaborate if helpful)",
  ];

  return pickRandom(variations);
}
