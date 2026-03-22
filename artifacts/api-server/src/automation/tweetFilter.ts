export interface Tweet {
  id: string;
  author: string;
  content: string;
  url: string;
}

const HIGH_INTENT_KEYWORDS = [
  "churn",
  "onboarding",
  "metrics drop",
  "retention",
  "conversion",
  "user drop",
  "struggling with",
  "how do you handle",
  "any advice",
  "anyone else facing",
  "frustrated with",
  "help with",
  "problem with",
  "failing at",
  "can't figure out",
  "losing users",
  "revenue dropped",
  "growth stalled",
  "activation rate",
  "feature request",
  "MRR",
  "ARR",
  "product market fit",
  "PMF",
  "B2B",
  "SaaS",
  "startup",
  "founder",
  "building",
  "launching",
  "side project",
  "indie hacker",
  "bootstrapped",
  "paying customers",
  "early adopters",
  "product feedback",
];

const EXCLUDE_KEYWORDS = [
  "meme",
  "lol",
  "lmao",
  "😂",
  "🤣",
  "viral",
  "follow me",
  "subscribe",
  "giveaway",
  "contest",
  "retweet to win",
  "crypto",
  "nft",
  "airdrop",
  "pump",
  "moon",
  "bet",
  "gamble",
  "politics",
  "election",
  "breaking news",
  "celebrity",
  "sports score",
];

const SAAS_FOUNDER_INDICATORS = [
  "saas",
  "software",
  "product",
  "startup",
  "founder",
  "ceo",
  "co-founder",
  "building",
  "shipped",
  "launched",
  "users",
  "customers",
  "revenue",
  "mrr",
  "arr",
  "growth",
  "b2b",
  "indie hacker",
  "bootstrapped",
  "series a",
  "seed round",
];

export function isTweetRelevant(tweet: Tweet): boolean {
  const content = tweet.content.toLowerCase();

  for (const exclude of EXCLUDE_KEYWORDS) {
    if (content.includes(exclude.toLowerCase())) {
      return false;
    }
  }

  const hasHighIntent = HIGH_INTENT_KEYWORDS.some((kw) => content.includes(kw.toLowerCase()));
  const hasSaasContext = SAAS_FOUNDER_INDICATORS.some((kw) => content.includes(kw.toLowerCase()));

  if (!hasHighIntent && !hasSaasContext) {
    return false;
  }

  if (content.length < 30) {
    return false;
  }

  return true;
}

export function scoreTweet(tweet: Tweet): number {
  const content = tweet.content.toLowerCase();
  let score = 0;

  for (const kw of HIGH_INTENT_KEYWORDS) {
    if (content.includes(kw.toLowerCase())) score += 2;
  }
  for (const kw of SAAS_FOUNDER_INDICATORS) {
    if (content.includes(kw.toLowerCase())) score += 1;
  }

  if (content.includes("?")) score += 1;

  return score;
}

export function filterAndRankTweets(tweets: Tweet[]): Tweet[] {
  return tweets
    .filter(isTweetRelevant)
    .map((t) => ({ tweet: t, score: scoreTweet(t) }))
    .sort((a, b) => b.score - a.score)
    .map(({ tweet }) => tweet);
}
