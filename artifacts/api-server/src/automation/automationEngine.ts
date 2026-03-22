import { db } from "@workspace/db";
import { automationConfigTable, replyLogTable, dailyStatsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";
import { ensureLoggedIn, searchTweets, postReply } from "./browserAutomation";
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
        dailyReplyLimit: 30,
        minDelayMinutes: 10,
        maxDelayMinutes: 25,
        isRunning: false,
        searchQueries: ["SaaS churn", "onboarding problem", "startup founder struggling", "metrics drop saas", "user retention problem"],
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

async function runOneCycle() {
  const config = await getConfig();

  const todayCount = await getTodayRepliesCount();
  if (todayCount >= (config.dailyReplyLimit || 30)) {
    logger.info({ todayCount, limit: config.dailyReplyLimit }, "Daily reply limit reached, skipping cycle");
    return;
  }

  const loggedIn = await ensureLoggedIn();
  if (!loggedIn) {
    logger.error("Cannot proceed — not logged in to X");
    await incrementDailyStat("errorsCount");
    return;
  }

  const queries = (config.searchQueries as string[]) || ["SaaS startup problems", "founder churn"];
  const queryToRun = queries[Math.floor(Math.random() * queries.length)];

  logger.info({ query: queryToRun }, "Running automation cycle");
  const rawTweets = await searchTweets(queryToRun, 25);

  await incrementDailyStat("tweetsScanned");
  for (let i = 0; i < rawTweets.length - 1; i++) {
    await incrementDailyStat("tweetsScanned");
  }

  const filtered: Tweet[] = filterAndRankTweets(rawTweets).filter((t) => !repliedTweetIds.has(t.id));

  if (filtered.length === 0) {
    logger.info("No relevant tweets found in this cycle");
    return;
  }

  const tweet = filtered[0];
  repliedTweetIds.add(tweet.id);

  if (repliedTweetIds.size > 1000) {
    const arr = Array.from(repliedTweetIds);
    repliedTweetIds = new Set(arr.slice(-500));
  }

  const reply = generateReplyWithContext(tweet);

  logger.info({ tweetId: tweet.id, author: tweet.author }, "Attempting to reply");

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
    logger.info({ tweetId: tweet.id }, "Reply logged successfully");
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
