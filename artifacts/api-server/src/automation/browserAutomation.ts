import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { logger } from "../lib/logger";
import { saveCookies, getSavedCookies, invalidateSession, getCredentials } from "./sessionManager";
import { Tweet } from "./tweetFilter";

let browser: Browser | null = null;
let browserContext: BrowserContext | null = null;

async function randomDelay(min: number = 800, max: number = 2500): Promise<void> {
  const ms = Math.floor(Math.random() * (max - min) + min);
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function humanType(page: Page, selector: string, text: string): Promise<void> {
  await page.click(selector);
  await randomDelay(200, 500);
  for (const char of text) {
    await page.keyboard.type(char);
    await randomDelay(50, 180);
  }
}

async function humanScroll(page: Page): Promise<void> {
  const scrollAmount = Math.floor(Math.random() * 300 + 100);
  await page.mouse.wheel(0, scrollAmount);
  await randomDelay(500, 1200);
}

function findSystemChromium(): string | undefined {
  const { execSync } = require("child_process");
  const { existsSync } = require("fs");
  try {
    const path = execSync("which chromium chromium-browser google-chrome 2>/dev/null | head -1", { encoding: "utf8" }).trim();
    if (path && existsSync(path)) return path;
  } catch {}
  const fallbacks = [
    "/nix/store/qa9cnw4v5xkxyip6mb9kxqfq1z4x2dx1-chromium-138.0.7204.100/bin/chromium",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  ];
  for (const p of fallbacks) {
    if (existsSync(p)) return p;
  }
  return undefined;
}

export async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) {
    const executablePath = findSystemChromium();
    logger.info({ executablePath: executablePath || "playwright-bundled" }, "Launching browser");
    browser = await chromium.launch({
      headless: true,
      executablePath,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--disable-gpu",
        "--disable-software-rasterizer",
        "--window-size=1920,1080",
        "--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      ],
    });
    logger.info("Browser launched");
  }
  return browser;
}

export async function getContext(): Promise<BrowserContext> {
  if (!browserContext) {
    const b = await getBrowser();
    const savedSession = await getSavedCookies();

    browserContext = await b.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      locale: "en-US",
      timezoneId: "America/New_York",
    });

    if (savedSession?.cookies) {
      await browserContext.addCookies(savedSession.cookies as never);
      logger.info("Loaded saved session cookies");
    }
  }
  return browserContext;
}

export async function closeBrowser(): Promise<void> {
  if (browserContext) {
    await browserContext.close();
    browserContext = null;
  }
  if (browser) {
    await browser.close();
    browser = null;
  }
  logger.info("Browser closed");
}

export async function loginToX(email: string, password: string): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();

  try {
    logger.info("Navigating to X login page");
    await page.goto("https://x.com/i/flow/login", { waitUntil: "networkidle", timeout: 30000 });
    await randomDelay(2000, 4000);

    const emailInput = await page.waitForSelector('input[autocomplete="username"]', { timeout: 15000 });
    await humanType(page, 'input[autocomplete="username"]', email);
    await randomDelay(800, 1500);

    await page.keyboard.press("Enter");
    await randomDelay(1500, 3000);

    const unusualActivity = await page.$('input[data-testid="ocfEnterTextTextInput"]');
    if (unusualActivity) {
      logger.warn("X is asking for unusual activity verification (username)");
      await humanType(page, 'input[data-testid="ocfEnterTextTextInput"]', email.split("@")[0]);
      await page.keyboard.press("Enter");
      await randomDelay(1500, 3000);
    }

    const passwordInput = await page.waitForSelector('input[name="password"]', { timeout: 15000 });
    await humanType(page, 'input[name="password"]', password);
    await randomDelay(800, 1500);

    await page.keyboard.press("Enter");
    await randomDelay(3000, 5000);

    const currentUrl = page.url();
    if (currentUrl.includes("x.com/home") || currentUrl.includes("twitter.com/home")) {
      const cookies = await context.cookies();
      await saveCookies(email, cookies as never);
      logger.info("Login successful, session saved");
      await page.close();
      return true;
    } else {
      logger.error({ url: currentUrl }, "Login failed - unexpected URL after login");
      await page.close();
      return false;
    }
  } catch (err) {
    logger.error({ err }, "Login error");
    await page.close();
    return false;
  }
}

export async function isSessionActive(): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();
  try {
    await page.goto("https://x.com/home", { waitUntil: "networkidle", timeout: 20000 });
    await randomDelay(2000, 3000);
    const url = page.url();
    const isActive = url.includes("/home") || url.includes("x.com/home");
    await page.close();
    return isActive;
  } catch (err) {
    logger.error({ err }, "Session check error");
    await page.close();
    return false;
  }
}

export async function ensureLoggedIn(): Promise<boolean> {
  const savedSession = await getSavedCookies();

  if (savedSession?.cookies) {
    if (browserContext) {
      await browserContext.close();
      browserContext = null;
    }
    const context = await getContext();
    await context.addCookies(savedSession.cookies as never);

    const active = await isSessionActive();
    if (active) {
      logger.info("Existing session is valid");
      return true;
    }
    logger.warn("Saved session expired, re-logging in");
    await invalidateSession(savedSession.email);
    if (browserContext) {
      await browserContext.close();
      browserContext = null;
    }
  }

  const creds = await getCredentials();
  if (!creds) {
    logger.error("No credentials found, cannot login");
    return false;
  }

  return await loginToX(creds.email, creds.password);
}

export async function searchTweets(query: string, maxResults: number = 20): Promise<Tweet[]> {
  const context = await getContext();
  const page = await context.newPage();
  const tweets: Tweet[] = [];

  try {
    const encodedQuery = encodeURIComponent(`${query} -filter:replies lang:en`);
    const searchUrl = `https://x.com/search?q=${encodedQuery}&src=typed_query&f=live`;

    logger.info({ query, url: searchUrl }, "Searching tweets");
    await page.goto(searchUrl, { waitUntil: "networkidle", timeout: 30000 });
    await randomDelay(2000, 4000);

    await humanScroll(page);
    await randomDelay(1000, 2000);
    await humanScroll(page);
    await randomDelay(1000, 2000);

    const tweetElements = await page.$$('[data-testid="tweet"]');

    for (const el of tweetElements.slice(0, maxResults)) {
      try {
        const tweetText = await el.$eval('[data-testid="tweetText"]', (node) => node.textContent || "").catch(() => "");
        const authorHandle = await el.$eval('[data-testid="User-Name"]', (node) => node.textContent || "").catch(() => "unknown");
        const tweetLink = await el.$eval('a[href*="/status/"]', (node) => (node as HTMLAnchorElement).href || "").catch(() => "");

        const tweetIdMatch = tweetLink.match(/\/status\/(\d+)/);
        const tweetId = tweetIdMatch ? tweetIdMatch[1] : `${Date.now()}-${Math.random()}`;

        if (tweetText && tweetText.length > 20) {
          tweets.push({
            id: tweetId,
            author: authorHandle,
            content: tweetText,
            url: tweetLink,
          });
        }
      } catch {}
    }

    logger.info({ query, found: tweets.length }, "Tweet search complete");
    await page.close();
    return tweets;
  } catch (err) {
    logger.error({ err, query }, "Error searching tweets");
    await page.close();
    return [];
  }
}

export async function postReply(tweetUrl: string, replyText: string): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();

  try {
    logger.info({ tweetUrl }, "Opening tweet to reply");
    await page.goto(tweetUrl, { waitUntil: "networkidle", timeout: 30000 });
    await randomDelay(2000, 4000);

    await humanScroll(page);
    await randomDelay(800, 1500);

    const replyButton = await page.$('[data-testid="reply"]');
    if (!replyButton) {
      logger.warn({ tweetUrl }, "Reply button not found");
      await page.close();
      return false;
    }

    await replyButton.click();
    await randomDelay(1000, 2000);

    const replyInput = await page.waitForSelector('[data-testid="tweetTextarea_0"]', { timeout: 10000 });
    if (!replyInput) {
      logger.warn({ tweetUrl }, "Reply input not found");
      await page.close();
      return false;
    }

    await replyInput.click();
    await randomDelay(300, 700);

    for (const char of replyText) {
      await page.keyboard.type(char);
      await randomDelay(40, 160);
    }

    await randomDelay(1000, 2500);

    const submitButton = await page.$('[data-testid="tweetButton"]');
    if (!submitButton) {
      logger.warn({ tweetUrl }, "Submit button not found");
      await page.close();
      return false;
    }

    await submitButton.click();
    await randomDelay(2000, 4000);

    logger.info({ tweetUrl }, "Reply posted successfully");
    await page.close();
    return true;
  } catch (err) {
    logger.error({ err, tweetUrl }, "Error posting reply");
    await page.close();
    return false;
  }
}
