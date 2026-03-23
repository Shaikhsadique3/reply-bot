import { db } from "@workspace/db";
import { automationConfigTable, replyLogTable, dailyStatsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";
import { ensureLoggedIn, searchTweets, scrapeHomeFeed, scrapeHashtag, postReply } from "./browserAutomation";
import { filterAndRankTweets, Tweet } from "./tweetFilter";
import { generateReplyWithContext } from "./replyGenerator";

type EngineStatus = "idle" | "running" | "stopping" | "error";

let engineStatus: EngineStatus = "idle";
let engineLoopTimer: ReturnType<typeof setTimeout> | null = null;
let repliedTweetIds: Set<string> = new Set();

function getTodayDate(): string {
  return new Date().toISOString().split("T")[0];
}

async function getOrCreateDailyStats() {
  const today = getTodayDate();
  const existing = await db.select().from(dailyStatsTable).where(eq(dailyStatsTable.date, today)).limit(1);
  if (existing.length > 0) return existing[0];

  const created = await db
    .insert(dailyStatsTable)
    .values({ date: today, repliesPosted: 0, tweetsScanned: 0, errorsCount: 0 })
    .returning();
  return created[0];
}

async function incrementDailyStat(field: "repliesPosted" | "tweetsScanned" | "errorsCount") {
  const today = getTodayDate();
  const stats = await getOrCreateDailyStats();
  const current = (stats[field] || 0) + 1;
  await db
    .update(dailyStatsTable)
    .set({ [field]: current, updatedAt: new Date() })
    .where(eq(dailyStatsTable.date, today));
}

async function getConfig() {
  let configs = await db.select().from(automationConfigTable).limit(1);
  if (configs.length === 0) {
    const inserted = await db
      .insert(automationConfigTable)
      .values({
        dailyReplyLimit: 40,
        minDelayMinutes: 8,
        maxDelayMinutes: 20,
        isRunning: false,
        searchQueries: [
          "struggling with churn saas",
          "founder onboarding problem",
          "startup growth stalled",
          "SaaS retention issue",
          "losing users after signup",
          "product market fit founder",
          "bootstrapped saas mrr",
          "b2b startup fundraising",
          "indie hacker revenue growth",
          "startup activation problem",
        ],
      })
      .returning();
    return inserted[0];
  }
  return configs[0];
}

async function getTodayRepliesCount(): Promise<number> {
  const today = getTodayDate();
  const stats = await db.select().from(dailyStatsTable).where(eq(dailyStatsTable.date, today)).limit(1);
  return stats[0]?.repliesPosted || 0;
}

async function randomDelayMinutes(minMinutes: number, maxMinutes: number): Promise<void> {
  const minutes = Math.random() * (maxMinutes - minMinutes) + minMinutes;
  const ms = Math.floor(minutes * 60 * 1000);
  logger.info({ delayMinutes: minutes.toFixed(1) }, "Waiting before next cycle");
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// How many tweets to reply to per cycle (balanced for natural behaviour)
const REPLIES_PER_CYCLE = 3;

// Community hashtags to rotate through
const COMMUNITY_HASHTAGS = [
  "buildinpublic",
  "indiehackers",
  "startups",
  "founders",
  "saas",
  "buildinpublic",   // doubled so it appears more often
  "solofounder",
  "bootstrapped",
  "makerlog",
  "sideproject",
];

let hashtagIndex = 0;
function nextHashtag(): string {
  const tag = COMMUNITY_HASHTAGS[hashtagIndex % COMMUNITY_HASHTAGS.length];
  hashtagIndex++;
  return tag;
}

// Cycle counter — used to decide which sources to use
let cycleCount = 0;

// Short human-like delay between replies within a cycle (30–90 seconds)
async function intraCycleDelay(): Promise<void> {
  const ms = Math.floor(Math.random() * 60_000 + 30_000);
  logger.info({ delaySeconds: Math.round(ms / 1000) }, "Pausing between replies");
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function runOneCycle() {
  const config = await getConfig();

  const todayCount = await getTodayRepliesCount();
  const dailyLimit = config.dailyReplyLimit || 40;

  if (todayCount >= dailyLimit) {
    logger.info({ todayCount, limit: dailyLimit }, "Daily reply limit reached, skipping cycle");
    return;
  }

  const loggedIn = await ensureLoggedIn();
  if (!loggedIn) {
    logger.error("Cannot proceed — not logged in to X");
    await incrementDailyStat("errorsCount");
    return;
  }

  cycleCount++;

  const allTweets: Tweet[] = [];
  const queries = (config.searchQueries as string[]) || ["SaaS founder", "startup growth"];

  // === SOURCE 1: Home feed (every cycle) ===
  logger.info("Collecting from home feed");
  const feedTweets = await scrapeHomeFeed(35);
  allTweets.push(...feedTweets);

  // === SOURCE 2: Community hashtag (every cycle, rotating) ===
  const hashtag = nextHashtag();
  logger.info({ hashtag }, "Collecting from hashtag");
  const hashtagTweets = await scrapeHashtag(hashtag, 30);
  allTweets.push(...hashtagTweets);

  // === SOURCE 3: Keyword search (every cycle, 2 random queries) ===
  const shuffled = [...queries].sort(() => Math.random() - 0.5);
  const queriesToRun = shuffled.slice(0, 2);
  for (const q of queriesToRun) {
    logger.info({ query: q }, "Keyword search");
    const tweets = await searchTweets(q, 20);
    allTweets.push(...tweets);
  }

  // === SOURCE 4: Build in public deep search (every other cycle) ===
  if (cycleCount % 2 === 0) {
    const bipTweets = await searchTweets("build in public startup", 20);
    allTweets.push(...bipTweets);
  }

  // Count total scanned (deduplicated)
  const uniqueScanned = new Map<string, Tweet>();
  for (const t of allTweets) uniqueScanned.set(t.id, t);
  const scanCount = uniqueScanned.size;
  for (let i = 0; i < scanCount; i++) await incrementDailyStat("tweetsScanned");

  // Filter, rank, and remove already-replied
  const filtered: Tweet[] = filterAndRankTweets(Array.from(uniqueScanned.values()))
    .filter((t) => !repliedTweetIds.has(t.id));

  if (filtered.length === 0) {
    logger.info("No new relevant tweets found in this cycle");
    return;
  }

  // Trim memory set
  if (repliedTweetIds.size > 2000) {
    const arr = Array.from(repliedTweetIds);
    repliedTweetIds = new Set(arr.slice(-1000));
  }

  // Reply to top N tweets this cycle (respecting daily limit)
  const remaining = dailyLimit - (await getTodayRepliesCount());
  const toReply = filtered.slice(0, Math.min(REPLIES_PER_CYCLE, remaining));

  logger.info({ found: filtered.length, replyingTo: toReply.length }, "Cycle: replying to top tweets");

  for (let i = 0; i < toReply.length; i++) {
    const tweet = toReply[i];
    repliedTweetIds.add(tweet.id);

    const reply = generateReplyWithContext(tweet);
    logger.info({ tweetId: tweet.id, author: tweet.author }, "Attempting reply");

    const success = await postReply(tweet.url, reply);

    if (success) {
      await db.insert(replyLogTable).values({
        tweetId: tweet.id,
        tweetAuthor: tweet.author,
        tweetContent: tweet.content.slice(0, 500),
        replyContent: reply,
        status: "posted",
        postedAt: new Date(),
      });
      await incrementDailyStat("repliesPosted");
      logger.info({ tweetId: tweet.id }, "Reply posted ✓");
    } else {
      await db.insert(replyLogTable).values({
        tweetId: tweet.id,
        tweetAuthor: tweet.author,
        tweetContent: tweet.content.slice(0, 500),
        replyContent: reply,
        status: "failed",
        errorMessage: "Post failed",
      });
      await incrementDailyStat("errorsCount");
      logger.warn({ tweetId: tweet.id }, "Reply failed");
    }

    // Short delay between replies within the same cycle (skip after last one)
    if (i < toReply.length - 1 && engineStatus === "running") {
      await intraCycleDelay();
    }
  }
}

async function engineLoop() {
  if (engineStatus !== "running") return;

  try {
    await runOneCycle();
  } catch (err) {
    logger.error({ err }, "Engine cycle error");
    await incrementDailyStat("errorsCount");
  }

  if (engineStatus !== "running") return;

  const config = await getConfig();
  const minDelay = config.minDelayMinutes || 10;
  const maxDelay = config.maxDelayMinutes || 25;

  const randomBreakChance = Math.random();
  if (randomBreakChance < 0.2) {
    const extraBreak = Math.floor(Math.random() * 15 + 5);
    logger.info({ extraBreak }, "Taking a random human-like break");
    await new Promise((resolve) => setTimeout(resolve, extraBreak * 60 * 1000));
  }

  if (engineStatus !== "running") return;
  await randomDelayMinutes(minDelay, maxDelay);

  if (engineStatus === "running") {
    engineLoopTimer = setTimeout(engineLoop, 0);
  }
}

export async function startEngine(): Promise<{ success: boolean; message: string }> {
  if (engineStatus === "running") {
    return { success: false, message: "Engine is already running" };
  }

  engineStatus = "running";
  logger.info("Automation engine starting");

  await db.update(automationConfigTable).set({ isRunning: true, updatedAt: new Date() }).where(eq(automationConfigTable.id, 1));

  engineLoopTimer = setTimeout(engineLoop, 0);

  return { success: true, message: "Automation engine started" };
}

export async function stopEngine(): Promise<{ success: boolean; message: string }> {
  if (engineStatus === "idle") {
    return { success: false, message: "Engine is not running" };
  }

  engineStatus = "stopping";
  if (engineLoopTimer) {
    clearTimeout(engineLoopTimer);
    engineLoopTimer = null;
  }
  engineStatus = "idle";

  await db.update(automationConfigTable).set({ isRunning: false, updatedAt: new Date() }).where(eq(automationConfigTable.id, 1)).catch(() => {});

  logger.info("Automation engine stopped");
  return { success: true, message: "Automation engine stopped" };
}

export function getEngineStatus(): EngineStatus {
  return engineStatus;
}
