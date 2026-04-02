import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { automationConfigTable, replyLogTable, dailyStatsTable, xSessionTable, originalPostsTable, productProfileTable } from "@workspace/db/schema";
import { eq, desc } from "drizzle-orm";
import { saveCredentials, saveTokenManually, saveXProfile } from "../automation/sessionManager";
import { loginToX, closeBrowser } from "../automation/browserAutomation";
import { startEngine, stopEngine, getEngineStatus, registerOurReplyTweetId } from "../automation/automationEngine";
import { z } from "zod";

const router: IRouter = Router();

router.post("/credentials", async (req, res) => {
  const schema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid credentials", details: parsed.error.issues });
    return;
  }

  const { email, password } = parsed.data;

  try {
    await saveCredentials(email, password);
    req.log.info({ email }, "Credentials saved, attempting login");

    const success = await loginToX(email, password);
    if (success) {
      res.json({ success: true, message: "Credentials saved and session established" });
    } else {
      res.status(401).json({ success: false, message: "Credentials saved but login failed. Check your email/password." });
    }
  } catch (err) {
    req.log.error({ err }, "Error saving credentials");
    res.status(500).json({ error: "Failed to save credentials" });
  }
});

router.get("/session", async (req, res) => {
  try {
    const sessions = await db.select({
      email: xSessionTable.email,
      sessionValid: xSessionTable.sessionValid,
      lastLoginAt: xSessionTable.lastLoginAt,
      xUsername: xSessionTable.xUsername,
      xDisplayName: xSessionTable.xDisplayName,
      xAvatarUrl: xSessionTable.xAvatarUrl,
    }).from(xSessionTable).limit(1);

    if (sessions.length === 0) {
      res.json({ hasSession: false, message: "No credentials configured" });
      return;
    }

    res.json({
      hasSession: true,
      email: sessions[0].email,
      sessionValid: sessions[0].sessionValid,
      lastLoginAt: sessions[0].lastLoginAt,
      xUsername: sessions[0].xUsername,
      xDisplayName: sessions[0].xDisplayName,
      xAvatarUrl: sessions[0].xAvatarUrl,
    });
  } catch (err) {
    req.log.error({ err }, "Error checking session — DB may not be ready yet");
    res.json({ hasSession: false, message: "Database unavailable" });
  }
});

router.post("/import-token", async (req, res) => {
  const schema = z.object({
    authToken: z.string().min(10, "auth_token is too short"),
    xUsername: z.string().optional(),
    xDisplayName: z.string().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid token", details: parsed.error.issues });
    return;
  }

  try {
    await saveTokenManually(parsed.data.authToken);

    if (parsed.data.xUsername || parsed.data.xDisplayName) {
      const sessions = await db.select({ email: xSessionTable.email }).from(xSessionTable).limit(1);
      if (sessions.length > 0) {
        const username = parsed.data.xUsername?.replace(/^@/, "");
        await saveXProfile(sessions[0].email, {
          xUsername: username,
          xDisplayName: parsed.data.xDisplayName,
          xAvatarUrl: username ? `https://unavatar.io/x/${username}` : undefined,
        });
      }
    }

    res.json({ success: true, message: "Session token saved. Engine can now start." });
  } catch (err) {
    req.log.error({ err }, "Error saving manual token");
    res.status(500).json({ error: "Failed to save token" });
  }
});

router.delete("/session", async (req, res) => {
  try {
    await db.delete(xSessionTable);
    req.log.info("Session disconnected");
    res.json({ success: true, message: "Account disconnected" });
  } catch (err) {
    req.log.error({ err }, "Error disconnecting session");
    res.status(500).json({ error: "Failed to disconnect" });
  }
});

router.post("/start", async (req, res) => {
  try {
    const result = await startEngine();
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error starting engine");
    res.status(500).json({ error: "Failed to start engine" });
  }
});

router.post("/stop", async (req, res) => {
  try {
    const result = await stopEngine();
    await closeBrowser();
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Error stopping engine");
    res.status(500).json({ error: "Failed to stop engine" });
  }
});

router.get("/status", async (req, res) => {
  try {
    const engineInfo = getEngineStatus();
    const config = await db.select().from(automationConfigTable).limit(1);
    const today = new Date().toISOString().split("T")[0];
    const todayStats = await db.select().from(dailyStatsTable).where(eq(dailyStatsTable.date, today)).limit(1);

    res.json({
      engineStatus: engineInfo.status,
      pendingViralCount: engineInfo.pendingViralCount,
      originalPostsTodayCount: engineInfo.originalPostsTodayCount,
      config: config[0] || null,
      todayStats: todayStats[0] || { repliesPosted: 0, tweetsScanned: 0, errorsCount: 0 },
    });
  } catch (err) {
    req.log.error({ err }, "Error getting status");
    res.status(500).json({ error: "Failed to get status" });
  }
});

router.get("/config", async (req, res) => {
  try {
    const configs = await db.select().from(automationConfigTable).limit(1);
    res.json(configs[0] || { message: "No config found" });
  } catch (err) {
    req.log.error({ err }, "Error getting config");
    res.status(500).json({ error: "Failed to get config" });
  }
});

router.put("/config", async (req, res) => {
  const schema = z.object({
    dailyReplyLimit: z.number().min(1).max(100).optional(),
    minDelayMinutes: z.number().min(1).max(120).optional(),
    maxDelayMinutes: z.number().min(1).max(180).optional(),
    activeHoursStart: z.number().min(0).max(23).optional(),
    activeHoursEnd: z.number().min(0).max(23).optional(),
    searchQueries: z.array(z.string()).min(1).optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid config", details: parsed.error.issues });
    return;
  }

  try {
    const existing = await db.select().from(automationConfigTable).limit(1);

    if (existing.length === 0) {
      const inserted = await db
        .insert(automationConfigTable)
        .values({ ...parsed.data, isRunning: false })
        .returning();
      res.json(inserted[0]);
    } else {
      const updated = await db
        .update(automationConfigTable)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(automationConfigTable.id, existing[0].id))
        .returning();
      res.json(updated[0]);
    }
  } catch (err) {
    req.log.error({ err }, "Error updating config");
    res.status(500).json({ error: "Failed to update config" });
  }
});

router.get("/logs", async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit) || "50"), 200);
    const logs = await db.select().from(replyLogTable).orderBy(desc(replyLogTable.createdAt)).limit(limit);
    res.json({ logs, total: logs.length });
  } catch (err) {
    req.log.error({ err }, "Error getting logs");
    res.status(500).json({ error: "Failed to get logs" });
  }
});

router.get("/conversations", async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit) || "100"), 500);
    const replyBacks = await db
      .select()
      .from(replyLogTable)
      .where(eq(replyLogTable.source, "reply_back"))
      .orderBy(desc(replyLogTable.createdAt))
      .limit(limit);
    res.json({ conversations: replyBacks, total: replyBacks.length });
  } catch (err) {
    req.log.error({ err }, "Error getting conversations");
    res.status(500).json({ error: "Failed to get conversations" });
  }
});

router.get("/stats", async (req, res) => {
  try {
    const stats = await db.select().from(dailyStatsTable).orderBy(desc(dailyStatsTable.date)).limit(30);
    res.json({ stats });
  } catch (err) {
    req.log.error({ err }, "Error getting stats");
    res.status(500).json({ error: "Failed to get stats" });
  }
});

router.get("/posts", async (req, res) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit) || "50"), 200);
    const posts = await db.select().from(originalPostsTable).orderBy(desc(originalPostsTable.createdAt)).limit(limit);
    res.json({ posts, total: posts.length });
  } catch (err) {
    req.log.error({ err }, "Error getting original posts");
    res.status(500).json({ error: "Failed to get posts" });
  }
});

router.post("/logs/:id/mark-posted", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid log ID" });
    return;
  }
  try {
    const existing = await db.select().from(replyLogTable).where(eq(replyLogTable.id, id)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: "Log not found" });
      return;
    }
    const updated = await db
      .update(replyLogTable)
      .set({ status: "posted", postedAt: new Date() })
      .where(eq(replyLogTable.id, id))
      .returning();

    // Increment daily stat
    const today = new Date().toISOString().split("T")[0];
    const stats = await db.select().from(dailyStatsTable).where(eq(dailyStatsTable.date, today)).limit(1);
    if (stats.length > 0) {
      await db
        .update(dailyStatsTable)
        .set({ repliesPosted: (stats[0].repliesPosted || 0) + 1, updatedAt: new Date() })
        .where(eq(dailyStatsTable.date, today));
    } else {
      await db.insert(dailyStatsTable).values({ date: today, repliesPosted: 1, tweetsScanned: 0, errorsCount: 0 });
    }

    res.json({ success: true, log: updated[0] });
  } catch (err) {
    req.log.error({ err }, "Error marking reply as posted");
    res.status(500).json({ error: "Failed to update log" });
  }
});

router.post("/logs/:id/record-reply-url", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid log ID" });
    return;
  }

  const schema = z.object({ tweetUrl: z.string().url() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid tweet URL" });
    return;
  }

  const match = parsed.data.tweetUrl.match(/\/status\/(\d+)/);
  if (!match) {
    res.status(400).json({ error: "Could not extract tweet ID from URL. Make sure it's a valid X/Twitter tweet URL." });
    return;
  }
  const tweetId = match[1];

  try {
    const updated = await db
      .update(replyLogTable)
      .set({ ourReplyTweetId: tweetId })
      .where(eq(replyLogTable.id, id))
      .returning();

    registerOurReplyTweetId(tweetId);

    req.log.info({ logId: id, tweetId }, "Recorded our reply tweet ID for reply-back tracking");
    res.json({ success: true, tweetId, log: updated[0] });
  } catch (err) {
    req.log.error({ err }, "Error recording reply tweet URL");
    res.status(500).json({ error: "Failed to record tweet URL" });
  }
});

router.get("/product-profile", async (req, res) => {
  try {
    const profiles = await db.select().from(productProfileTable).limit(1);
    res.json(profiles[0] || null);
  } catch (err) {
    req.log.error({ err }, "Error getting product profile");
    res.status(500).json({ error: "Failed to get product profile" });
  }
});

router.put("/product-profile", async (req, res) => {
  const schema = z.object({
    name: z.string().min(1, "Product name is required"),
    description: z.string().min(1, "Description is required"),
    benefits: z.string().min(1, "Benefits are required"),
    useCases: z.string().min(1, "Use cases are required"),
    targetAudience: z.string().min(1, "Target audience is required"),
    promotionEnabled: z.boolean().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid input", details: parsed.error.issues });
    return;
  }

  try {
    const existing = await db.select().from(productProfileTable).limit(1);
    if (existing.length === 0) {
      const inserted = await db.insert(productProfileTable).values(parsed.data).returning();
      res.json(inserted[0]);
    } else {
      const updated = await db
        .update(productProfileTable)
        .set({ ...parsed.data, updatedAt: new Date() })
        .where(eq(productProfileTable.id, existing[0].id))
        .returning();
      res.json(updated[0]);
    }
  } catch (err) {
    req.log.error({ err }, "Error saving product profile");
    res.status(500).json({ error: "Failed to save product profile" });
  }
});

export default router;
