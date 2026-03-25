export interface Tweet {
  id: string;
  author: string;
  content: string;
  url: string;
  timestamp?: Date;
  replyCount?: number;
}

export function estimateTweetAgeHours(tweet: Tweet): number {
  if (tweet.timestamp) {
    return (Date.now() - tweet.timestamp.getTime()) / (1000 * 60 * 60);
  }
  const numericId = /^\d+$/.test(tweet.id) ? BigInt(tweet.id) : 0n;
  if (numericId > 0n) {
    const TWITTER_EPOCH = 1288834974657n;
    const tweetTimestampMs = (numericId >> 22n) + TWITTER_EPOCH;
    return (Date.now() - Number(tweetTimestampMs)) / (1000 * 60 * 60);
  }
  // Unknown age — treat as too old to be safe (do not reply to unknown-age tweets)
  return Infinity;
}

const HIGH_INTENT_KEYWORDS = [
  // Pain keywords
  "churn", "churning", "losing users", "cancel", "cancellation",
  "struggling with", "frustrated with", "help with", "problem with",
  "can't figure out", "how do you handle", "any advice", "anyone else facing",
  "failing at", "stuck on", "what am i missing", "open to feedback",
  // Growth metrics
  "metrics drop", "revenue dropped", "growth stalled", "conversion rate",
  "activation rate", "retention", "MRR", "ARR", "revenue", "paid users",
  "paying customers", "growth", "traction",
  // Startup moments
  "launched", "launching", "just shipped", "we built", "just released",
  "first paying customer", "first 100 users", "reached $", "hit $",
  "product market fit", "PMF", "early adopters", "beta",
  // Questions that signal engagement
  "how do you", "how does", "what's your", "what is your", "should i",
  "advice on", "thoughts on", "anyone tried", "best way to",
];

const SAAS_FOUNDER_INDICATORS = [
  "saas", "software", "product", "startup", "founder", "ceo",
  "co-founder", "cofounder", "building", "shipped", "launched",
  "users", "customers", "b2b", "indie hacker", "indiehacker",
  "bootstrapped", "series a", "seed round", "self-funded",
  "open source", "side project", "my product", "my app", "my tool",
  "our product", "our app", "we built", "i built", "we're building",
];

const EXCLUDE_KEYWORDS = [
  "meme", "lol", "lmao", "😂", "🤣", "viral",
  "follow me", "follow back", "subscribe", "giveaway", "contest",
  "retweet to win", "rt to win", "crypto", "nft", "airdrop",
  "pump", "moon", "bet", "gamble", "politics", "election",
  "breaking news", "celebrity", "sports score", "breaking:",
  "i'm selling", "dm for price", "link in bio",
];

export function isTweetRelevant(tweet: Tweet): boolean {
  const content = tweet.content.toLowerCase();

  // Hard exclude
  for (const exclude of EXCLUDE_KEYWORDS) {
    if (content.includes(exclude.toLowerCase())) return false;
  }

  // Too short to be meaningful
  if (content.length < 40) return false;

  const hasHighIntent = HIGH_INTENT_KEYWORDS.some((kw) => content.includes(kw.toLowerCase()));
  const hasSaasContext = SAAS_FOUNDER_INDICATORS.some((kw) => content.includes(kw.toLowerCase()));

  // Pass if it has either signal
  return hasHighIntent || hasSaasContext;
}

export function scoreTweet(tweet: Tweet): number {
  const content = tweet.content.toLowerCase();
  let score = 0;

  // High-intent words are worth more
  for (const kw of HIGH_INTENT_KEYWORDS) {
    if (content.includes(kw.toLowerCase())) score += 3;
  }

  // SaaS context words
  for (const kw of SAAS_FOUNDER_INDICATORS) {
    if (content.includes(kw.toLowerCase())) score += 1;
  }

  // Questions get bonus — they invite engagement
  if (content.includes("?")) score += 2;

  // Tweets with numbers/metrics tend to be more substantive
  if (/\d+%|\$\d+|\d+k|\d+ users|\d+ customers/i.test(content)) score += 3;

  // Pain words double bonus
  const painWords = ["struggling", "frustrated", "stuck", "help", "advice", "problem", "issue", "failing"];
  for (const pw of painWords) {
    if (content.includes(pw)) score += 2;
  }

  return score;
}

export function filterAndRankTweets(tweets: Tweet[]): Tweet[] {
  return tweets
    .filter(isTweetRelevant)
    .map((t) => ({ tweet: t, score: scoreTweet(t) }))
    .sort((a, b) => b.score - a.score)
    .map(({ tweet }) => tweet);
}
