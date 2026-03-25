import { db } from "@workspace/db";
import { xSessionTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { logger } from "../lib/logger";
import crypto from "crypto";

const ENCRYPTION_KEY = process.env.SESSION_ENCRYPTION_KEY || "x-automation-engine-key-32bytes!";
const ALGORITHM = "aes-256-gcm";

function encryptPassword(password: string): string {
  const key = Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32));
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(password, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag();
  return iv.toString("hex") + ":" + tag.toString("hex") + ":" + encrypted;
}

function decryptPassword(encryptedData: string): string {
  const key = Buffer.from(ENCRYPTION_KEY.padEnd(32).slice(0, 32));
  const parts = encryptedData.split(":");
  const iv = Buffer.from(parts[0], "hex");
  const tag = Buffer.from(parts[1], "hex");
  const encrypted = parts[2];
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export async function saveCredentials(email: string, password: string): Promise<void> {
  const encrypted = encryptPassword(password);
  const existing = await db.select().from(xSessionTable).where(eq(xSessionTable.email, email)).limit(1);

  if (existing.length > 0) {
    await db
      .update(xSessionTable)
      .set({
        passwordEncrypted: encrypted,
        sessionValid: false,
        cookies: null,
        updatedAt: new Date(),
      })
      .where(eq(xSessionTable.email, email));
  } else {
    await db.insert(xSessionTable).values({
      email,
      passwordEncrypted: encrypted,
      sessionValid: false,
    });
  }
  logger.info({ email }, "Credentials saved securely");
}

export async function getCredentials(): Promise<{ email: string; password: string } | null> {
  const sessions = await db.select().from(xSessionTable).limit(1);
  if (sessions.length === 0) return null;
  const session = sessions[0];
  if (!session.passwordEncrypted || session.passwordEncrypted === "manual" || !session.passwordEncrypted.includes(":")) {
    return null;
  }
  return {
    email: session.email,
    password: decryptPassword(session.passwordEncrypted),
  };
}

export async function saveXProfile(email: string, profile: { xUsername?: string; xDisplayName?: string; xAvatarUrl?: string }): Promise<void> {
  await db
    .update(xSessionTable)
    .set({
      xUsername: profile.xUsername ?? null,
      xDisplayName: profile.xDisplayName ?? null,
      xAvatarUrl: profile.xAvatarUrl ?? null,
      updatedAt: new Date(),
    })
    .where(eq(xSessionTable.email, email));
  logger.info({ email, ...profile }, "X profile info saved");
}

export async function saveCookies(email: string, cookies: object[]): Promise<void> {
  await db
    .update(xSessionTable)
    .set({
      cookies: cookies as never,
      sessionValid: true,
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(xSessionTable.email, email));
  logger.info({ email }, "Session cookies saved");
}

export async function getSavedCookies(): Promise<{ email: string; cookies: object[] } | null> {
  const sessions = await db.select().from(xSessionTable).where(eq(xSessionTable.sessionValid, true)).limit(1);
  if (sessions.length === 0 || !sessions[0].cookies) return null;
  return {
    email: sessions[0].email,
    cookies: sessions[0].cookies as object[],
  };
}

export async function invalidateSession(email: string): Promise<void> {
  await db
    .update(xSessionTable)
    .set({ sessionValid: false, cookies: null, updatedAt: new Date() })
    .where(eq(xSessionTable.email, email));
  logger.warn({ email }, "Session invalidated");
}

export async function hasValidSession(): Promise<boolean> {
  const sessions = await db.select().from(xSessionTable).where(eq(xSessionTable.sessionValid, true)).limit(1);
  return sessions.length > 0 && !!sessions[0].cookies;
}

export async function saveTokenManually(authToken: string): Promise<void> {
  // Build a minimal Playwright-compatible cookie set from the auth_token
  const cookies = [
    {
      name: "auth_token",
      value: authToken,
      domain: ".x.com",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "None" as const,
    },
    {
      name: "auth_token",
      value: authToken,
      domain: ".twitter.com",
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "None" as const,
    },
  ];

  const existing = await db.select().from(xSessionTable).limit(1);

  if (existing.length > 0) {
    await db
      .update(xSessionTable)
      .set({
        cookies: cookies as never,
        sessionValid: true,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(xSessionTable.email, existing[0].email));
    logger.info({ email: existing[0].email }, "Manual auth_token saved — session marked valid");
  } else {
    // No account row yet — create a placeholder
    await db.insert(xSessionTable).values({
      email: "manual-token@x.com",
      passwordEncrypted: "manual",
      sessionValid: true,
      cookies: cookies as never,
      lastLoginAt: new Date(),
    });
    logger.info("Manual auth_token saved with placeholder account row");
  }
}
