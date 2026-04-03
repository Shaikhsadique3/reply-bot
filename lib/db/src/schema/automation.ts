import { pgTable, text, integer, boolean, timestamp, serial, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const xSessionTable = pgTable("x_sessions", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordEncrypted: text("password_encrypted").notNull(),
  cookies: jsonb("cookies"),
  sessionValid: boolean("session_valid").default(false),
  lastLoginAt: timestamp("last_login_at"),
  xUsername: text("x_username"),
  xDisplayName: text("x_display_name"),
  xAvatarUrl: text("x_avatar_url"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const automationConfigTable = pgTable("automation_config", {
  id: serial("id").primaryKey(),
  dailyReplyLimit: integer("daily_reply_limit").default(30),
  minDelayMinutes: integer("min_delay_minutes").default(10),
  maxDelayMinutes: integer("max_delay_minutes").default(25),
  activeHoursStart: integer("active_hours_start").default(0),
  activeHoursEnd: integer("active_hours_end").default(23),
  activeDays: jsonb("active_days").default([0, 1, 2, 3, 4, 5, 6]),
  isRunning: boolean("is_running").default(false),
  searchQueries: jsonb("search_queries").default(["SaaS churn", "onboarding problem", "startup founder", "metrics drop", "user retention"]),
  telegramBotToken: text("telegram_bot_token"),
  telegramChatId: text("telegram_chat_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const replyLogTable = pgTable("reply_logs", {
  id: serial("id").primaryKey(),
  tweetId: text("tweet_id").notNull(),
  tweetAuthor: text("tweet_author").notNull(),
  tweetContent: text("tweet_content").notNull(),
  replyContent: text("reply_content").notNull(),
  status: text("status").notNull().default("pending"),
  errorMessage: text("error_message"),
  postedAt: timestamp("posted_at"),
  ourReplyTweetId: text("our_reply_tweet_id"),
  tweetUrl: text("tweet_url"),
  source: text("source").notNull().default("proactive"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const dailyStatsTable = pgTable("daily_stats", {
  id: serial("id").primaryKey(),
  date: text("date").notNull().unique(),
  repliesPosted: integer("replies_posted").default(0),
  tweetsScanned: integer("tweets_scanned").default(0),
  errorsCount: integer("errors_count").default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const originalPostsTable = pgTable("original_posts", {
  id: serial("id").primaryKey(),
  content: text("content").notNull(),
  triggerTweetId: text("trigger_tweet_id"),
  triggerContext: text("trigger_context"),
  status: text("status").notNull().default("posted"),
  postedAt: timestamp("posted_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const productProfileTable = pgTable("product_profile", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  benefits: text("benefits").notNull(),
  useCases: text("use_cases").notNull(),
  targetAudience: text("target_audience").notNull(),
  promotionEnabled: boolean("promotion_enabled").default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertXSessionSchema = createInsertSchema(xSessionTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertConfigSchema = createInsertSchema(automationConfigTable).omit({ id: true, createdAt: true, updatedAt: true });
export const insertReplyLogSchema = createInsertSchema(replyLogTable).omit({ id: true, createdAt: true });
export const insertProductProfileSchema = createInsertSchema(productProfileTable).omit({ id: true, createdAt: true, updatedAt: true });

export type XSession = typeof xSessionTable.$inferSelect;
export type InsertXSession = z.infer<typeof insertXSessionSchema>;
export type AutomationConfig = typeof automationConfigTable.$inferSelect;
export type InsertConfig = z.infer<typeof insertConfigSchema>;
export type ReplyLog = typeof replyLogTable.$inferSelect;
export type InsertReplyLog = z.infer<typeof insertReplyLogSchema>;
export type DailyStats = typeof dailyStatsTable.$inferSelect;
export type OriginalPost = typeof originalPostsTable.$inferSelect;
export type ProductProfile = typeof productProfileTable.$inferSelect;
export type InsertProductProfile = z.infer<typeof insertProductProfileSchema>;
