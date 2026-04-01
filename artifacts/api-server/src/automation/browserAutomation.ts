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

// Stealth script — hides the headless browser from X.com's bot detection
const STEALTH_SCRIPT = `
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
  Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
  window.chrome = { runtime: {} };
  const originalQuery = window.navigator.permissions.query;
  window.navigator.permissions.query = (parameters) =>
    parameters.name === 'notifications'
      ? Promise.resolve({ state: Notification.permission })
      : originalQuery(parameters);
`;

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
        "--disable-blink-features=AutomationControlled",
        "--window-size=1280,900",
      ],
    });
    logger.info("Browser launched");
  }
  return browser;
}

export async function getContext(): Promise<BrowserContext> {
  if (!browserContext) {
    const b = await getBrowser();
    browserContext = await b.newContext({
      viewport: { width: 1280, height: 900 },
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      locale: "en-US",
      timezoneId: "America/New_York",
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    // Inject stealth script on every new page to hide automation signals
    await browserContext.addInitScript(STEALTH_SCRIPT);
  }
  return browserContext;
}

export async function closeBrowser(): Promise<void> {
  if (browserContext) {
    await browserContext.close().catch(() => {});
    browserContext = null;
  }
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
  logger.info("Browser closed");
}

export async function loginToX(email: string, password: string): Promise<boolean> {
  if (browserContext) {
    await browserContext.close().catch(() => {});
    browserContext = null;
  }

  const context = await getContext();
  const page = await context.newPage();

  try {
    logger.info("Navigating to X login page");

    // Use domcontentloaded — X never fully reaches networkidle
    await page.goto("https://x.com/i/flow/login", {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    // Wait for the page to hydrate and render the email input
    await randomDelay(3000, 5000);

    // Try multiple selectors for the email/username field
    const emailSelectors = [
      'input[autocomplete="username"]',
      'input[name="text"]',
      'input[type="text"]',
    ];
    let emailSelector: string | null = null;
    for (const sel of emailSelectors) {
      const el = await page.$(sel);
      if (el) { emailSelector = sel; break; }
    }

    if (!emailSelector) {
      logger.error("Could not find email input on X login page");
      await page.close();
      return false;
    }

    logger.info({ selector: emailSelector }, "Found email input, typing email");
    await humanType(page, emailSelector, email);
    await randomDelay(800, 1500);

    await page.keyboard.press("Enter");
    await randomDelay(3000, 5000);

    // Check for unusual activity / verify username step
    const unusualActivity = await page.$('input[data-testid="ocfEnterTextTextInput"]');
    if (unusualActivity) {
      logger.warn("X is asking for unusual activity verification (username)");
      await humanType(page, 'input[data-testid="ocfEnterTextTextInput"]', email.split("@")[0]);
      await page.keyboard.press("Enter");
      await randomDelay(3000, 5000);
    }

    // Wait for and find the password field
    const passwordSelectors = ['input[name="password"]', 'input[type="password"]'];
    let passwordSelector: string | null = null;
    for (const sel of passwordSelectors) {
      try {
        await page.waitForSelector(sel, { timeout: 15000 });
        passwordSelector = sel;
        break;
      } catch {}
    }

    if (!passwordSelector) {
      const currentUrl = page.url();
      logger.error({ url: currentUrl }, "Could not find password field");
      await page.close();
      return false;
    }

    logger.info("Found password input, typing password");
    await humanType(page, passwordSelector, password);
    await randomDelay(800, 1500);

    await page.keyboard.press("Enter");

    // Wait for redirect — X redirects to /home on success
    await randomDelay(5000, 8000);

    const currentUrl = page.url();
    logger.info({ url: currentUrl }, "URL after login attempt");

    const isLoggedIn =
      currentUrl.includes("x.com/home") ||
      currentUrl.includes("twitter.com/home") ||
      currentUrl.includes("x.com/i/") ||
      (!currentUrl.includes("login") && !currentUrl.includes("flow") && currentUrl.includes("x.com"));

    if (isLoggedIn) {
      const cookies = await context.cookies();
      await saveCookies(email, cookies as never);
      logger.info({ url: currentUrl }, "Login successful, session saved");
      await page.close();
      return true;
    } else {
      logger.error({ url: currentUrl }, "Login failed - unexpected URL after login");
      await page.close();
      return false;
    }
  } catch (err) {
    logger.error({ err }, "Login error");
    await page.close().catch(() => {});
    return false;
  }
}

export async function isSessionActive(): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();
  try {
    await page.goto("https://x.com/home", {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await randomDelay(3000, 5000);
    const url = page.url();
    const isActive = url.includes("/home") && !url.includes("login");
    logger.info({ url, isActive }, "Session check result");
    await page.close();
    return isActive;
  } catch (err) {
    logger.error({ err }, "Session check error");
    await page.close().catch(() => {});
    return false;
  }
}

export async function ensureLoggedIn(): Promise<boolean> {
  const savedSession = await getSavedCookies();

  if (savedSession?.cookies) {
    // Rebuild context with saved cookies
    if (browserContext) {
      await browserContext.close().catch(() => {});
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
      await browserContext.close().catch(() => {});
      browserContext = null;
    }
  }

  const creds = await getCredentials();
  if (!creds) {
    logger.error("No credentials found — go to Account Setup to connect your X account");
    return false;
  }

  logger.info({ email: creds.email }, "Attempting login with saved credentials");
  return await loginToX(creds.email, creds.password);
}

export async function searchTweets(query: string, maxResults: number = 20): Promise<Tweet[]> {
  const context = await getContext();
  const page = await context.newPage();
  const tweets: Tweet[] = [];

  try {
    const encodedQuery = encodeURIComponent(`${query} -filter:replies lang:en`);
    const searchUrl = `https://x.com/search?q=${encodedQuery}&src=typed_query&f=live`;

    logger.info({ query }, "Searching tweets");
    await page.goto(searchUrl, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    // Wait for dynamic content to render
    await randomDelay(4000, 6000);
    await humanScroll(page);
    await randomDelay(2000, 3000);
    await humanScroll(page);
    await randomDelay(1500, 2500);

    const tweetElements = await page.$$('[data-testid="tweet"]');
    logger.info({ count: tweetElements.length }, "Found tweet elements");

    for (const el of tweetElements.slice(0, maxResults)) {
      try {
        const tweetText = await el.$eval('[data-testid="tweetText"]', (node) => node.textContent || "").catch(() => "");
        const authorHandle = await el.$eval('[data-testid="User-Name"]', (node) => node.textContent || "").catch(() => "unknown");
        const tweetLink = await el.$eval('a[href*="/status/"]', (node) => (node as HTMLAnchorElement).href || "").catch(() => "");
        const tweetDatetime = await el.$eval("time", (node) => (node as HTMLTimeElement).getAttribute("datetime") || "").catch(() => "");
        const replyAriaLabel = await el.$eval('[data-testid="reply"]', (node) => node.getAttribute("aria-label") || "").catch(() => "");
        const replyMatch = replyAriaLabel.match(/(\d[\d,]*)/);
        const replyCount = replyMatch ? parseInt(replyMatch[1].replace(/,/g, "")) : 0;

        const tweetIdMatch = tweetLink.match(/\/status\/(\d+)/);
        const tweetId = tweetIdMatch ? tweetIdMatch[1] : `${Date.now()}-${Math.random()}`;
        const timestamp = tweetDatetime ? new Date(tweetDatetime) : undefined;

        if (tweetText && tweetText.length > 20) {
          tweets.push({
            id: tweetId,
            author: authorHandle,
            content: tweetText,
            url: tweetLink,
            timestamp,
            replyCount,
          });
        }
      } catch {}
    }

    logger.info({ query, found: tweets.length }, "Tweet search complete");
    await page.close();
    return tweets;
  } catch (err) {
    logger.error({ err, query }, "Error searching tweets");
    await page.close().catch(() => {});
    return [];
  }
}

export async function scrapeHomeFeed(maxResults: number = 30): Promise<Tweet[]> {
  const context = await getContext();
  const page = await context.newPage();
  const tweets: Tweet[] = [];

  try {
    logger.info("Scraping home feed");
    await page.goto("https://x.com/home", {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    await randomDelay(4000, 6000);

    // Scroll several times to load more tweets
    for (let i = 0; i < 4; i++) {
      await humanScroll(page);
      await randomDelay(1500, 2500);
    }

    const tweetElements = await page.$$('[data-testid="tweet"]');
    logger.info({ count: tweetElements.length }, "Home feed tweets found");

    for (const el of tweetElements.slice(0, maxResults)) {
      try {
        const tweetText = await el.$eval('[data-testid="tweetText"]', (node) => node.textContent || "").catch(() => "");
        const authorHandle = await el.$eval('[data-testid="User-Name"]', (node) => node.textContent || "").catch(() => "unknown");
        const tweetLink = await el.$eval('a[href*="/status/"]', (node) => (node as HTMLAnchorElement).href || "").catch(() => "");
        const tweetDatetime = await el.$eval("time", (node) => (node as HTMLTimeElement).getAttribute("datetime") || "").catch(() => "");
        const replyAriaLabel = await el.$eval('[data-testid="reply"]', (node) => node.getAttribute("aria-label") || "").catch(() => "");
        const replyMatch = replyAriaLabel.match(/(\d[\d,]*)/);
        const replyCount = replyMatch ? parseInt(replyMatch[1].replace(/,/g, "")) : 0;

        const tweetIdMatch = tweetLink.match(/\/status\/(\d+)/);
        const tweetId = tweetIdMatch ? tweetIdMatch[1] : `${Date.now()}-${Math.random()}`;
        const timestamp = tweetDatetime ? new Date(tweetDatetime) : undefined;

        if (tweetText && tweetText.length > 20 && tweetLink) {
          tweets.push({ id: tweetId, author: authorHandle, content: tweetText, url: tweetLink, timestamp, replyCount });
        }
      } catch {}
    }

    logger.info({ found: tweets.length }, "Home feed scrape complete");
    await page.close();
    return tweets;
  } catch (err) {
    logger.error({ err }, "Error scraping home feed");
    await page.close().catch(() => {});
    return [];
  }
}

export async function scrapeHashtag(hashtag: string, maxResults: number = 25): Promise<Tweet[]> {
  // Use the search function with hashtag — no `-filter:replies` here so we catch community posts too
  const context = await getContext();
  const page = await context.newPage();
  const tweets: Tweet[] = [];

  try {
    const encodedQuery = encodeURIComponent(`#${hashtag} lang:en`);
    const searchUrl = `https://x.com/search?q=${encodedQuery}&src=typed_query&f=live`;

    logger.info({ hashtag }, "Scraping hashtag");
    await page.goto(searchUrl, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    await randomDelay(4000, 6000);
    await humanScroll(page);
    await randomDelay(2000, 3000);
    await humanScroll(page);
    await randomDelay(1500, 2500);

    const tweetElements = await page.$$('[data-testid="tweet"]');
    logger.info({ hashtag, count: tweetElements.length }, "Hashtag tweets found");

    for (const el of tweetElements.slice(0, maxResults)) {
      try {
        const tweetText = await el.$eval('[data-testid="tweetText"]', (node) => node.textContent || "").catch(() => "");
        const authorHandle = await el.$eval('[data-testid="User-Name"]', (node) => node.textContent || "").catch(() => "unknown");
        const tweetLink = await el.$eval('a[href*="/status/"]', (node) => (node as HTMLAnchorElement).href || "").catch(() => "");
        const tweetDatetime = await el.$eval("time", (node) => (node as HTMLTimeElement).getAttribute("datetime") || "").catch(() => "");
        const replyAriaLabel = await el.$eval('[data-testid="reply"]', (node) => node.getAttribute("aria-label") || "").catch(() => "");
        const replyMatch = replyAriaLabel.match(/(\d[\d,]*)/);
        const replyCount = replyMatch ? parseInt(replyMatch[1].replace(/,/g, "")) : 0;

        const tweetIdMatch = tweetLink.match(/\/status\/(\d+)/);
        const tweetId = tweetIdMatch ? tweetIdMatch[1] : `${Date.now()}-${Math.random()}`;
        const timestamp = tweetDatetime ? new Date(tweetDatetime) : undefined;

        if (tweetText && tweetText.length > 20 && tweetLink) {
          tweets.push({ id: tweetId, author: authorHandle, content: tweetText, url: tweetLink, timestamp, replyCount });
        }
      } catch {}
    }

    logger.info({ hashtag, found: tweets.length }, "Hashtag scrape complete");
    await page.close();
    return tweets;
  } catch (err) {
    logger.error({ err, hashtag }, "Error scraping hashtag");
    await page.close().catch(() => {});
    return [];
  }
}

export async function postTweet(content: string): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();
  try {
    logger.info("Opening home to compose tweet");
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 45000 });
    await randomDelay(3000, 5000);

    const composeBtn = await page.$('[data-testid="SideNav_NewTweet_Button"]');
    if (composeBtn) {
      await composeBtn.click();
      await randomDelay(1500, 2500);
    }

    const textarea = await page.waitForSelector('[data-testid="tweetTextarea_0"]', { timeout: 15000 });
    if (!textarea) {
      logger.warn("Could not find tweet compose textarea");
      await page.close();
      return false;
    }

    await textarea.click();
    await randomDelay(300, 600);

    for (const char of content) {
      await page.keyboard.type(char);
      await randomDelay(35, 130);
    }

    await randomDelay(2000, 4000);

    const submitButton = await page.$('[data-testid="tweetButton"]');
    if (!submitButton) {
      logger.warn("Tweet submit button not found");
      await page.close();
      return false;
    }

    await submitButton.click();
    await randomDelay(3000, 5000);
    logger.info("Original tweet posted ✓");
    await page.close();
    return true;
  } catch (err) {
    logger.error({ err }, "Error posting original tweet");
    await page.close().catch(() => {});
    return false;
  }
}

export async function likeTweet(tweetUrl: string): Promise<boolean> {
  const context = await getContext();
  const page = await context.newPage();
  try {
    await page.goto(tweetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    await randomDelay(2000, 4000);

    const likeButton = await page.$('[data-testid="like"]');
    if (likeButton) {
      await likeButton.click();
      await randomDelay(800, 1500);
      logger.info({ tweetUrl }, "Tweet liked ✓");
    }
    await page.close();
    return true;
  } catch (err) {
    logger.warn({ err, tweetUrl }, "Could not like tweet (non-critical)");
    await page.close().catch(() => {});
    return false;
  }
}

export interface PostReplyResult {
  success: boolean;
  replyTweetId?: string;
}

export async function postReply(tweetUrl: string, replyText: string): Promise<PostReplyResult> {
  const context = await getContext();
  const page = await context.newPage();
  let capturedReplyTweetId: string | undefined;

  // Intercept X's CreateTweet GraphQL response to capture our reply's tweet ID
  await page.route("**/graphql/**/CreateTweet*", async (route) => {
    const response = await route.fetch();
    try {
      const json = await response.json();
      const result =
        json?.data?.create_tweet?.tweet_results?.result ||
        json?.data?.create_tweet?.tweet_result?.result;
      const id = result?.rest_id || result?.legacy?.id_str;
      if (id) {
        capturedReplyTweetId = id;
        logger.debug({ capturedReplyTweetId }, "Captured our reply tweet ID");
      }
    } catch {}
    await route.fulfill({ response });
  });

  try {
    logger.info({ tweetUrl }, "Opening tweet to reply");
    await page.goto(tweetUrl, {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    // Wait for the tweet page to fully render and tweet articles to load
    await page.waitForSelector('article[data-testid="tweet"]', { timeout: 20000 }).catch(() => null);
    await randomDelay(2000, 3000);

    // Check for reply restrictions on main tweet
    const replyRestricted = await page.$('[data-testid="replyRestrictions"]').catch(() => null);
    if (replyRestricted) {
      logger.warn({ tweetUrl }, "Tweet has reply restrictions — skipping");
      await page.close();
      return { success: false };
    }

    // Extract the tweet ID from the URL to find the EXACT article for this tweet
    // This handles cases where the tweet is a reply (has a parent tweet above it)
    const tweetIdFromUrl = tweetUrl.split("/status/")[1]?.split("?")[0];

    // Try to find the specific article for this tweet by matching its link href
    // The tweet article contains an anchor like /username/status/TWEETID
    let replyButton = null;

    // Strategy 1: find article that contains a link with this tweet's ID
    if (tweetIdFromUrl) {
      const allArticles = await page.$$('article[data-testid="tweet"]').catch(() => []);
      logger.info({ tweetUrl, articleCount: allArticles.length, tweetIdFromUrl }, "Found tweet articles on page");
      for (const article of allArticles) {
        const hasLink = await article.$(`a[href*="/status/${tweetIdFromUrl}"]`).catch(() => null);
        if (hasLink) {
          replyButton = await article.$('[data-testid="reply"]').catch(() => null);
          if (replyButton) {
            logger.info({ tweetUrl }, "Found reply button on target tweet article");
            break;
          }
        }
      }
    }

    // Strategy 2: fall back to the LAST article's reply button
    // (on tweet detail pages the main tweet is usually the last article before replies start)
    if (!replyButton) {
      logger.warn({ tweetUrl }, "Target article not found by ID, trying last article");
      const allArticles = await page.$$('article[data-testid="tweet"]').catch(() => []);
      if (allArticles.length > 0) {
        const lastArticle = allArticles[allArticles.length - 1];
        replyButton = await lastArticle.$('[data-testid="reply"]').catch(() => null);
      }
    }

    // Strategy 3: find any reply button on the page as last resort
    if (!replyButton) {
      logger.warn({ tweetUrl }, "Trying any reply button on page as fallback");
      replyButton = await page.$('[data-testid="reply"]').catch(() => null);
    }

    if (!replyButton) {
      logger.warn({ tweetUrl }, "No reply button found anywhere — tweet may have restricted replies");
      await page.close();
      return { success: false };
    }

    logger.info({ tweetUrl }, "Clicking reply button");

    // New X interface sometimes navigates to /compose/post on reply click.
    // We listen for that navigation and handle it instead of aborting.
    let navigatedToCompose = false;
    const navigationPromise = page.waitForURL("**/compose/post**", { timeout: 5000 })
      .then(() => { navigatedToCompose = true; })
      .catch(() => {});

    await replyButton.click();
    await randomDelay(2500, 3500);
    await navigationPromise;

    const currentUrl = page.url();
    logger.info({ tweetUrl, currentUrl, navigatedToCompose }, "After reply button click");

    // Helper: find the reply textarea with multiple selectors for new and old X interface
    const findTextarea = async (): Promise<import("playwright").ElementHandle | null> => {
      const selectors = [
        '[data-testid="tweetTextarea_0"]',
        '[data-testid^="tweetTextarea"]',
        'div[contenteditable="true"][role="textbox"]',
        'div[contenteditable="true"][data-testid]',
        'div[contenteditable="true"]',
      ];
      for (const sel of selectors) {
        const el = await page.$(sel).catch(() => null);
        if (el) {
          logger.info({ tweetUrl, selector: sel }, "Found reply textarea");
          return el;
        }
      }
      return null;
    };

    let replyInput = null;

    if (navigatedToCompose) {
      // New X: page navigated to /compose/post — wait for compose textarea to appear
      logger.info({ tweetUrl }, "Handling new X compose page for reply");
      await page.waitForSelector('div[contenteditable="true"]', { timeout: 15000 }).catch(() => null);
      await randomDelay(1000, 1500);
      replyInput = await findTextarea();
    } else {
      // Old X or modal opened — check dialog first, then page-wide
      const dialog = await page.$('[role="dialog"]').catch(() => null);
      if (dialog) {
        logger.info({ tweetUrl }, "Reply modal/dialog opened");
        // Try selectors inside dialog first
        for (const sel of [
          '[data-testid="tweetTextarea_0"]',
          '[data-testid^="tweetTextarea"]',
          'div[contenteditable="true"][role="textbox"]',
          'div[contenteditable="true"]',
        ]) {
          replyInput = await dialog.$(sel).catch(() => null);
          if (replyInput) {
            logger.info({ tweetUrl, sel }, "Found textarea inside dialog");
            break;
          }
        }
      }

      if (!replyInput) {
        // Wait for inline textarea or compose page
        await page.waitForSelector('div[contenteditable="true"]', { timeout: 12000 }).catch(() => null);
        replyInput = await findTextarea();
      }

      if (!replyInput) {
        // Final retry: click reply button again
        logger.warn({ tweetUrl }, "Textarea not found, retrying reply button click");
        await replyButton.click().catch(() => {});
        await randomDelay(3000, 4000);
        await page.waitForSelector('div[contenteditable="true"]', { timeout: 12000 }).catch(() => null);
        replyInput = await findTextarea();
      }
    }

    if (!replyInput) {
      logger.warn({ tweetUrl }, "Reply input not found after all strategies — skipping");
      await page.close();
      return { success: false };
    }

    // Click to focus the textarea
    await replyInput.click();
    await randomDelay(700, 1200);

    // Type the reply word by word with human-like pauses (never paste)
    const words = replyText.split(" ");
    for (let i = 0; i < words.length; i++) {
      const word = words[i];
      for (const char of word) {
        await page.keyboard.type(char);
        await randomDelay(45, 140);
      }
      if (i < words.length - 1) {
        await page.keyboard.type(" ");
        await randomDelay(90, 250);
      }
    }

    await randomDelay(1500, 2500);

    // Find submit button — handles both old and new X interface
    // New X: button with text "Reply" or "Post"
    // Old X: data-testid="tweetButtonInline" or "tweetButton"
    const findSubmitButton = async () => {
      const testIdSelectors = [
        '[data-testid="tweetButtonInline"]',
        '[data-testid="tweetButton"]',
      ];
      for (const sel of testIdSelectors) {
        const btn = await page.$(sel).catch(() => null);
        if (btn) {
          const disabled = await btn.evaluate((el: Element) =>
            (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true"
          ).catch(() => true);
          if (!disabled) return { btn, sel };
        }
      }
      // New X interface: look for a button containing "Reply" or "Post" text
      const allButtons = await page.$$('button').catch(() => []);
      for (const btn of allButtons) {
        const text = await btn.evaluate((el) => el.textContent?.trim() || "").catch(() => "");
        if (text === "Reply" || text === "Post") {
          const disabled = await btn.evaluate((el: Element) =>
            (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true"
          ).catch(() => true);
          if (!disabled) return { btn, sel: `button[text="${text}"]` };
        }
      }
      return null;
    };

    let submitResult = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      submitResult = await findSubmitButton();
      if (submitResult) {
        logger.info({ tweetUrl, selector: submitResult.sel }, "Submit button found and enabled");
        break;
      }
      await randomDelay(800, 1000);
    }

    if (!submitResult) {
      logger.warn({ tweetUrl }, "Submit button not found or still disabled — aborting");
      await page.close();
      return { success: false };
    }

    await submitResult.btn.click();
    await randomDelay(4000, 6000);

    logger.info({ tweetUrl, replyTweetId: capturedReplyTweetId }, "Reply posted successfully");
    await page.close();
    return { success: true, replyTweetId: capturedReplyTweetId };
  } catch (err) {
    logger.error({ err, tweetUrl }, "Error posting reply");
    await page.close().catch(() => {});
    return { success: false };
  }
}

export interface NotificationTweet extends Tweet {
  replyToTweetId?: string;
}

export async function scrapeNotifications(maxResults: number = 20): Promise<NotificationTweet[]> {
  const context = await getContext();
  const page = await context.newPage();
  const notifications: NotificationTweet[] = [];

  try {
    logger.info("Scraping notifications/mentions");
    await page.goto("https://x.com/notifications/mentions", {
      waitUntil: "domcontentloaded",
      timeout: 45000,
    });

    await randomDelay(4000, 6000);
    await humanScroll(page);
    await randomDelay(2000, 3000);
    await humanScroll(page);
    await randomDelay(1500, 2500);

    const tweetElements = await page.$$('[data-testid="tweet"]');
    logger.info({ count: tweetElements.length }, "Notification tweet elements found");

    for (const el of tweetElements.slice(0, maxResults)) {
      try {
        const tweetText = await el.$eval('[data-testid="tweetText"]', (node) => node.textContent || "").catch(() => "");
        const authorHandle = await el.$eval('[data-testid="User-Name"]', (node) => node.textContent || "").catch(() => "unknown");
        const tweetLink = await el.$eval('a[href*="/status/"]', (node) => (node as HTMLAnchorElement).href || "").catch(() => "");
        const tweetDatetime = await el.$eval("time", (node) => (node as HTMLTimeElement).getAttribute("datetime") || "").catch(() => "");

        const tweetIdMatch = tweetLink.match(/\/status\/(\d+)/);
        const tweetId = tweetIdMatch ? tweetIdMatch[1] : "";

        if (!tweetId || !tweetText || tweetText.length < 5) continue;

        const timestamp = tweetDatetime ? new Date(tweetDatetime) : undefined;

        const allLinks = await el.$$eval('a[href*="/status/"]', (nodes) =>
          nodes.map((n) => (n as HTMLAnchorElement).href)
        ).catch(() => [] as string[]);

        let replyToTweetId: string | undefined;
        for (const link of allLinks) {
          const m = link.match(/\/status\/(\d+)/);
          if (m && m[1] !== tweetId) {
            replyToTweetId = m[1];
            break;
          }
        }

        notifications.push({
          id: tweetId,
          author: authorHandle,
          content: tweetText,
          url: tweetLink,
          timestamp,
          replyToTweetId,
        });
      } catch {}
    }

    logger.info({ found: notifications.length }, "Notifications scrape complete");
    await page.close();
    return notifications;
  } catch (err) {
    logger.error({ err }, "Error scraping notifications");
    await page.close().catch(() => {});
    return [];
  }
}
