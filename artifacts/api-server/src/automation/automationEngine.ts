import { db } from "@workspace/db";
import { automationConfigTable, replyLogTable, dailyStatsTable, originalPostsTable, productProfileTable } from "@workspace/db/schema";
import { eq, desc, gte } from "drizzle-orm";
import { logger } from "../lib/logger";
import { ensureLoggedIn, searchTweets, scrapeHomeFeed, scrapeHashtag, postReply, postTweet, likeTweet, scrapeNotifications } from "./browserAutomation";
import { filterAndRankTweets, estimateTweetAgeHours, Tweet } from "./tweetFilter";
import { generateReplyWithContext, generateConversationReply, generateViralPost, ProductContext } from "./replyGenerator";

type EngineStatus = "idle" | "running" | "stopping" | "error";

const MAX_TWEET_AGE_HOURS = 24;
const AUTHOR_COOLDOWN_HOURS = 72;
const VIRAL_REPLY_THRESHOLD = 20;
const MAX_ORIGINAL_POSTS_PER_DAY = 2;
const MIN_HOURS_BETWEEN_POSTS = 3;

let engineStatus: EngineStatus = "idle";
let engineLoopTimer: ReturnType<typeof setTimeout> | null = null;
let repliedTweetIds: Set<string> = new Set();
let notificationRepliedIds: Set<string> = new Set();
let repliedAuthors: Map<string, number> = new Map();
let viralTriggeredTweetIds: Set<string> = new Set();
let lastOriginalPostTime: number = 0;
let originalPostsTodayCount: number = 0;
let originalPostsDate: string = "";
// Tracks tweet IDs of OUR own posted replies — used to detect reply-backs
let ourReplyTweetIds: Set<string> = new Set();

let pendingViralTweets: Tweet[] = [];

function isAuthorOnCooldown(author: string): boolean {
  const lastReplied = repliedAuthors.get(author);
  if (!lastReplied) return false;
  const hoursAgo = (Date.now() - lastReplied) / (1000 * 60 * 60);
  return hoursAgo < AUTHOR_COOLDOWN_HOURS;
}

function markAuthorReplied(author: string): void {
  repliedAuthors.set(author, Date.now());
  if (repliedAuthors.size > 2000) {
    const now = Date.now();
    for (const [a, ts] of repliedAuthors.entries()) {
      if ((now - ts) / (1000 * 60 * 60) > AUTHOR_COOLDOWN_HOURS) {
        repliedAuthors.delete(a);
      }
    }
  }
}

let cachedActiveHoursStart: number = 0;
let cachedActiveHoursEnd: number = 23;

function getISTHour(): number {
  // IST = UTC + 5:30
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  return new Date(Date.now() + istOffsetMs).getUTCHours();
}

function isActiveHour(): boolean {
  const hour = getISTHour();
  const start = cachedActiveHoursStart;
  const end = cachedActiveHoursEnd;
  if (start <= end) {
    return hour >= start && hour <= end;
  }
  // overnight range e.g. 22–6
  return hour >= start || hour <= end;
}

async function loadRepliedIdsFromDb(): Promise<void> {
  try {
    // For duplicate-reply prevention: load last 7 days of replied tweet IDs
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentReplies = await db
      .select({
        tweetId: replyLogTable.tweetId,
        tweetAuthor: replyLogTable.tweetAuthor,
        postedAt: replyLogTable.postedAt,
        ourReplyTweetId: replyLogTable.ourReplyTweetId,
      })
      .from(replyLogTable)
      .where(gte(replyLogTable.createdAt, sevenDaysAgo))
      .orderBy(desc(replyLogTable.createdAt));
    for (const row of recentReplies) {
      repliedTweetIds.add(row.tweetId);
      // Rebuild our own reply tweet IDs so reply-back detection works across restarts
      if (row.ourReplyTweetId) {
        ourReplyTweetIds.add(row.ourReplyTweetId);
      }
    }

    // For author cooldown: load only last 72h (the exact cooldown window) — no count limit
    const cooldownWindowStart = new Date(Date.now() - AUTHOR_COOLDOWN_HOURS * 60 * 60 * 1000);
    const cooldownRows = await db
      .select({ tweetAuthor: replyLogTable.tweetAuthor, postedAt: replyLogTable.postedAt })
      .from(replyLogTable)
      .where(gte(replyLogTable.createdAt, cooldownWindowStart))
      .orderBy(desc(replyLogTable.createdAt));
    for (const row of cooldownRows) {
      if (row.postedAt) {
        const existingTs = repliedAuthors.get(row.tweetAuthor);
        const ts = new Date(row.postedAt).getTime();
        // Keep the most recent reply timestamp per author
        if (!existingTs || ts > existingTs) {
          repliedAuthors.set(row.tweetAuthor, ts);
        }
      }
    }

    logger.info(
      { tweetIdCount: repliedTweetIds.size, authorCooldownCount: repliedAuthors.size, ourReplyCount: ourReplyTweetIds.size },
      "Loaded replied tweet IDs (7d), author cooldowns (72h), and our reply tweet IDs from DB"
    );
  } catch (err) {
    logger.error({ err }, "Failed to load replied IDs from DB");
  }
}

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
        activeHoursStart: 0,
        activeHoursEnd: 23,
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
  cachedActiveHoursStart = config.activeHoursStart ?? 0;
  cachedActiveHoursEnd = config.activeHoursEnd ?? 23;

  if (!isActiveHour()) {
    logger.info(
      { istHour: getISTHour(), activeWindow: `${cachedActiveHoursStart}:00–${cachedActiveHoursEnd}:59 IST` },
      "Outside active hours (IST), skipping cycle"
    );
    return;
  }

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

  // Filter, rank, remove already-replied, skip old tweets, and enforce author cooldown
  const filtered: Tweet[] = filterAndRankTweets(Array.from(uniqueScanned.values()))
    .filter((t) => !repliedTweetIds.has(t.id))
    .filter((t) => {
      const ageHours = estimateTweetAgeHours(t);
      if (ageHours > MAX_TWEET_AGE_HOURS) {
        logger.debug({ tweetId: t.id, ageHours: ageHours.toFixed(1) }, "Skipping old tweet");
        return false;
      }
      return true;
    })
    .filter((t) => {
      if (isAuthorOnCooldown(t.author)) {
        logger.debug({ author: t.author }, "Skipping author on cooldown (72h)");
        return false;
      }
      return true;
    });

  // Collect viral tweets for potential original post later
  const viralCandidates = Array.from(uniqueScanned.values()).filter(
    (t) => (t.replyCount || 0) >= VIRAL_REPLY_THRESHOLD && !viralTriggeredTweetIds.has(t.id)
  );
  pendingViralTweets.push(...viralCandidates);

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

    let productCtx: ProductContext | undefined;
    try {
      const profiles = await db.select().from(productProfileTable).limit(1);
      if (profiles.length > 0 && profiles[0].promotionEnabled) {
        productCtx = {
          name: profiles[0].name,
          description: profiles[0].description,
          benefits: profiles[0].benefits,
          useCases: profiles[0].useCases,
          targetAudience: profiles[0].targetAudience,
        };
      }
    } catch { }
    const reply = generateReplyWithContext(tweet, productCtx);
    logger.info({ tweetId: tweet.id, author: tweet.author }, "Attempting reply");

    if (tweet.url && Math.random() < 0.4) {
      await likeTweet(tweet.url);
      await new Promise((res) => setTimeout(res, Math.floor(Math.random() * 5000 + 3000)));
    }

    const result = await postReply(tweet.url, reply);

    if (result.success) {
      markAuthorReplied(tweet.author);
      // Track our reply's tweet ID for reply-back detection
      if (result.replyTweetId) {
        ourReplyTweetIds.add(result.replyTweetId);
        if (ourReplyTweetIds.size > 5000) {
          const arr = Array.from(ourReplyTweetIds);
          ourReplyTweetIds = new Set(arr.slice(-2000));
        }
      }
      await db.insert(replyLogTable).values({
        tweetId: tweet.id,
        tweetAuthor: tweet.author,
        tweetContent: tweet.content.slice(0, 500),
        replyContent: reply,
        status: "posted",
        postedAt: new Date(),
        ourReplyTweetId: result.replyTweetId ?? null,
      });
      await incrementDailyStat("repliesPosted");
      logger.info({ tweetId: tweet.id, ourReplyTweetId: result.replyTweetId }, "Reply posted ✓");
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

async function checkViralAndPost(): Promise<void> {
  if (!isActiveHour()) return;

  const today = getTodayDate();
  if (originalPostsDate !== today) {
    originalPostsDate = today;
    originalPostsTodayCount = 0;
  }

  if (originalPostsTodayCount >= MAX_ORIGINAL_POSTS_PER_DAY) {
    logger.debug("Max original posts reached for today");
    pendingViralTweets = [];
    return;
  }

  const hoursSinceLastPost = (Date.now() - lastOriginalPostTime) / (1000 * 60 * 60);
  if (lastOriginalPostTime > 0 && hoursSinceLastPost < MIN_HOURS_BETWEEN_POSTS) {
    logger.debug({ hoursSinceLastPost: hoursSinceLastPost.toFixed(1) }, "Too soon since last original post");
    return;
  }

  if (pendingViralTweets.length === 0) return;

  const trigger = pendingViralTweets.shift()!;
  pendingViralTweets = pendingViralTweets.filter((t) => !viralTriggeredTweetIds.has(t.id));
  viralTriggeredTweetIds.add(trigger.id);

  const content = generateViralPost(trigger.content);
  logger.info({ triggerId: trigger.id, replyCount: trigger.replyCount }, "Posting original tweet based on viral conversation");

  const jitterMs = Math.floor(Math.random() * 10 * 60 * 1000 + 5 * 60 * 1000);
  await new Promise((res) => setTimeout(res, jitterMs));

  if (engineStatus !== "running") return;

  const success = await postTweet(content);

  if (success) {
    lastOriginalPostTime = Date.now();
    originalPostsTodayCount++;
    await db.insert(originalPostsTable).values({
      content,
      triggerTweetId: trigger.id,
      triggerContext: trigger.content.slice(0, 300),
      status: "posted",
      postedAt: new Date(),
    });
    logger.info({ originalPostsTodayCount }, "Original post recorded ✓");
  } else {
    await db.insert(originalPostsTable).values({
      content,
      triggerTweetId: trigger.id,
      triggerContext: trigger.content.slice(0, 300),
      status: "failed",
    });
    logger.warn("Original post failed");
  }

  if (viralTriggeredTweetIds.size > 500) {
    const arr = Array.from(viralTriggeredTweetIds);
    viralTriggeredTweetIds = new Set(arr.slice(-250));
  }
}

async function checkReplyBacks(): Promise<void> {
  logger.info("Checking notifications for reply-backs");
  try {
    const mentions = await scrapeNotifications(25);

    const config = await getConfig();
    const dailyLimit = config.dailyReplyLimit || 40;
    const todayCount = await getTodayRepliesCount();
    const remaining = dailyLimit - todayCount;

    if (remaining <= 0) {
      logger.info("Daily limit reached, skipping reply-back check");
      return;
    }

    let replyBackCount = 0;

    for (const mention of mentions) {
      if (replyBackCount >= Math.min(2, remaining)) break;
      if (engineStatus !== "running") break;

      if (notificationRepliedIds.has(mention.id)) continue;
      if (repliedTweetIds.has(mention.id)) continue;

      // Core filter: only reply if this mention is a direct reply to one of OUR tweets
      const isReplyToOurTweet = mention.replyToTweetId && ourReplyTweetIds.has(mention.replyToTweetId);
      if (!isReplyToOurTweet) {
        logger.debug(
          { mentionId: mention.id, replyToTweetId: mention.replyToTweetId },
          "Skipping mention — not a reply to our tweet"
        );
        continue;
      }

      // Skip if mention author is still on cooldown
      if (isAuthorOnCooldown(mention.author)) {
        logger.debug({ author: mention.author }, "Skipping mention — author on cooldown");
        continue;
      }

      // Look up context: find the exact reply log row whose ourReplyTweetId matches
      let originalContext: string | undefined;
      try {
        const originalLog = await db
          .select({ tweetContent: replyLogTable.tweetContent, replyContent: replyLogTable.replyContent })
          .from(replyLogTable)
          .where(eq(replyLogTable.ourReplyTweetId, mention.replyToTweetId!))
          .orderBy(desc(replyLogTable.createdAt))
          .limit(1);
        if (originalLog.length > 0) {
          originalContext = `Original tweet: ${originalLog[0].tweetContent}\nOur reply: ${originalLog[0].replyContent}`;
        }
      } catch {}

      const reply = generateConversationReply(mention.content, originalContext);

      logger.info(
        { mentionId: mention.id, author: mention.author, replyToTweetId: mention.replyToTweetId },
        "Replying back to conversation on our tweet"
      );
      const result = await postReply(mention.url, reply);

      notificationRepliedIds.add(mention.id);
      repliedTweetIds.add(mention.id);

      if (result.success) {
        // Track this reply-back's own tweet ID as well
        if (result.replyTweetId) {
          ourReplyTweetIds.add(result.replyTweetId);
        }
        await db.insert(replyLogTable).values({
          tweetId: mention.id,
          tweetAuthor: mention.author,
          tweetContent: mention.content.slice(0, 500),
          replyContent: reply,
          status: "posted",
          postedAt: new Date(),
          ourReplyTweetId: result.replyTweetId ?? null,
          source: "reply_back",
        });
        await incrementDailyStat("repliesPosted");
        replyBackCount++;
        logger.info({ mentionId: mention.id, ourReplyTweetId: result.replyTweetId }, "Reply-back posted ✓");
      } else {
        await db.insert(replyLogTable).values({
          tweetId: mention.id,
          tweetAuthor: mention.author,
          tweetContent: mention.content.slice(0, 500),
          replyContent: reply,
          status: "failed",
          errorMessage: "Reply-back failed",
          source: "reply_back",
        });
        await incrementDailyStat("errorsCount");
      }

      if (replyBackCount < Math.min(2, remaining) && engineStatus === "running") {
        await intraCycleDelay();
      }
    }

    if (notificationRepliedIds.size > 2000) {
      const arr = Array.from(notificationRepliedIds);
      notificationRepliedIds = new Set(arr.slice(-1000));
    }

    logger.info({ replyBackCount, trackedOurReplies: ourReplyTweetIds.size }, "Reply-back check complete");
  } catch (err) {
    logger.error({ err }, "Error in reply-back check");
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

  try {
    await checkReplyBacks();
  } catch (err) {
    logger.error({ err }, "Reply-back check error");
  }

  if (engineStatus !== "running") return;

  try {
    await checkViralAndPost();
  } catch (err) {
    logger.error({ err }, "Viral post check error");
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

  await loadRepliedIdsFromDb();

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

export function getEngineStatus(): { status: EngineStatus; pendingViralCount: number; originalPostsTodayCount: number } {
  return {
    status: engineStatus,
    pendingViralCount: pendingViralTweets.length,
    originalPostsTodayCount,
  };
}
