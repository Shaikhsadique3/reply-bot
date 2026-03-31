import { Tweet } from "./tweetFilter";

export interface ProductContext {
  name: string;
  description: string;
  benefits: string;
  useCases: string;
  targetAudience: string;
}

const REPLY_TEMPLATES = {
  churn: [
    "Churn is almost always an onboarding problem in disguise. Users churn when they never got to the 'aha moment'. What does your first-session flow look like?",
    "The fastest churn fix: call 3 churned users this week. Not a survey — an actual call. What they say will surprise you.",
    "Rule of thumb: if churn hits in week 1, it's an onboarding issue. Week 4+, it's a value delivery issue. Which one is yours?",
    "Churn prediction is more valuable than churn reaction. Early signals: login frequency drop, feature usage drop, support ticket spike. Tracking any of these?",
    "Counterintuitive churn fix — reduce features, not add them. Complexity kills retention for most SaaS. What's your core use case?",
  ],
  onboarding: [
    "Time-to-value is everything in onboarding. What's the single action that makes a new user say 'oh, THIS is why I signed up'? Get them there in under 5 minutes.",
    "Best onboarding hack: remove steps, not add them. Every extra click before the aha moment costs you users. What does your current flow look like?",
    "Progress bars and tooltips rarely fix onboarding. What actually works: showing the user their first real output within 60 seconds of signup.",
    "Onboarding optimization framework: map every step → measure drop-off at each → kill the step with highest drop-off. Repeat. Most teams skip this.",
    "The mistake most SaaS makes: onboarding teaches the product instead of delivering value. Users don't want to learn — they want results.",
  ],
  retention: [
    "Retention hack that works: email users who haven't logged in for 3 days with a single question — 'What stopped you?' The answers are gold.",
    "D7 retention is the most predictive metric for long-term growth. What's yours? Under 20% usually means the core value prop needs work.",
    "Habit formation is the key to retention. Your product needs to fit into an existing habit or create a new one. Which is yours designed for?",
    "Retention tip: find your power users (top 10% by usage), interview 5 of them, find the pattern. Build more of that for everyone else.",
    "The best retention tool is a win email. When a user hits a milestone, email them immediately celebrating the outcome. Makes them feel invested.",
  ],
  metrics: [
    "Metrics drops are symptoms, not causes. The real question is: which user cohort is dropping, and what changed for them? Aggregate data hides the truth.",
    "Before optimizing the metric, segment it. A 20% conversion drop that's entirely in one traffic source is very different from a universal drop.",
    "Growth stalls almost always come from one of three places: acquisition plateau, activation issue, or retention leak. Which one are your numbers pointing to?",
    "Data tip: look at your metrics by acquisition channel. The channel that's growing fastest is often also the one hurting your key metrics the most.",
    "When revenue drops, check NPS first. The users who are still paying but unhappy are your next churners. They're telling you what to fix.",
  ],
  growth: [
    "The fastest B2B growth lever in 2024 is still referrals from happy customers. Are you systematically asking for them? Most founders forget.",
    "Product-led growth works when your product creates shareable outputs — reports, designs, docs. If your product's output is invisible, PLG won't work.",
    "Counterintuitive growth tip: fire your bottom 20% of customers. They drain support, distort feedback, and slow you down. Your best customers will thank you.",
    "The B2B growth playbook that still works: niche down harder than feels comfortable, dominate that niche, then expand. Broad positioning kills conversion.",
    "Cold outbound still works when it's hyper-personalized to a pain. Generic sequences don't. What's the specific pain you solve for a specific ICP?",
  ],
  fundraising: [
    "Fundraising tip: investors fund momentum, not potential. Show MRR growth, not a hockey stick slide. What does your last 90 days look like?",
    "The best pitch deck is one that makes the investor feel the pain your users feel before showing the solution. Most founders skip straight to the solution.",
    "Seed-stage investors invest in founders more than ideas. Your unfair advantage — why YOU can win this — is the most important thing to communicate.",
    "VC feedback is often noise. The signal: are they asking about terms or asking more questions about the business? Questions = real interest.",
    "Before fundraising, get 3 customers to say in writing 'this product is critical to our business.' That's more powerful than any deck.",
  ],
  founder: [
    "The clearest signal a founder is building the right thing: customers complain when the product is down. Are you there yet?",
    "Most founders mistake 'working hard' for 'making progress'. The real question: what did you learn about your customers this week?",
    "Founder advice that doesn't get said enough: talk to 2 customers per week minimum, every week, forever. Everything else flows from that.",
    "The hardest founder skill isn't building — it's figuring out what NOT to build. How do you decide what to say no to?",
    "Burnout in founders almost always traces back to building for months without validation. Ship something small this week and get a real reaction.",
  ],
  product: [
    "Feature requests from users are almost always solutions, not problems. Ask 'why do you want this?' and you'll find the real problem to solve.",
    "The product teams that ship fastest do it by killing scope, not adding it. What's the smallest version of this that delivers the value?",
    "Product-market fit feeling: when customers are angrier about bugs than you are. When they file detailed bug reports because they can't live without it.",
    "Ruthless prioritization framework: will this make users successful faster? If not, it goes in the backlog. Most things go in the backlog.",
    "The best product insight comes from watching users use the product — not from what they say in interviews. Recording sessions changed everything for us.",
  ],
  general: [
    "Real question: what does your most successful customer look like? If you can describe them precisely, your growth strategy basically writes itself.",
    "One thing I've seen work consistently: weekly customer conversations → specific product change → measure impact. Most founders skip the last step.",
    "The bottleneck is almost never what it looks like. What do your best customers say is the #1 reason they stay?",
    "Genuine question — what's the single metric that would double your revenue if you doubled it? That's usually where to focus.",
    "Worth examining: are you solving a problem people have, or a problem people didn't know they had until they saw your product? Very different GTM.",
  ],
};

function detectTweetCategory(content: string): keyof typeof REPLY_TEMPLATES {
  const lower = content.toLowerCase();
  if (lower.includes("churn") || lower.includes("losing users") || lower.includes("cancel") || lower.includes("unsubscri")) return "churn";
  if (lower.includes("onboard") || lower.includes("activation") || lower.includes("new user") || lower.includes("sign up") || lower.includes("signup")) return "onboarding";
  if (lower.includes("retention") || lower.includes("coming back") || lower.includes("sticky") || lower.includes("d7") || lower.includes("d30")) return "retention";
  if (lower.includes("metric") || lower.includes("dropped") || lower.includes("decline") || lower.includes("growth stall") || lower.includes("plateau")) return "metrics";
  if (lower.includes("fundrais") || lower.includes("raise") || lower.includes("investor") || lower.includes("vc") || lower.includes("seed") || lower.includes("series a")) return "fundraising";
  if (lower.includes("mrr") || lower.includes("arr") || lower.includes("revenue") || lower.includes("conversion") || lower.includes("acquisition") || lower.includes("growth")) return "growth";
  if (lower.includes("feature") || lower.includes("product") || lower.includes("roadmap") || lower.includes("ship") || lower.includes("pmf") || lower.includes("product market")) return "product";
  if (lower.includes("founder") || lower.includes("building") || lower.includes("startup") || lower.includes("launch") || lower.includes("bootstrap")) return "founder";
  return "general";
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getProductLines(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

function findMostRelevantLine(tweetLower: string, lines: string[]): string {
  let best = lines[0];
  let bestScore = 0;
  for (const line of lines) {
    const words = line.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
    const score = words.filter((w) => tweetLower.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = line;
    }
  }
  return best;
}

function buildDynamicProductReply(tweet: Tweet, product: ProductContext): string {
  const tweetLower = tweet.content.toLowerCase();
  const benefitLines = getProductLines(product.benefits);
  const useCaseLines = getProductLines(product.useCases);

  const relevantBenefit = findMostRelevantLine(tweetLower, benefitLines);
  const relevantUseCase = findMostRelevantLine(tweetLower, useCaseLines);

  const openers = [
    `This is a problem ${product.name} was specifically built to solve.`,
    `Exactly the kind of challenge ${product.name} tackles.`,
    `We built ${product.name} because of this exact pain point.`,
    `${product.name} was designed for ${product.targetAudience} dealing with this.`,
    `Ran into this constantly — it's what pushed us to build ${product.name}.`,
  ];

  const connectors = [
    `The core idea: ${relevantUseCase.charAt(0).toLowerCase() + relevantUseCase.slice(1)}.`,
    `What it does: ${product.description.split('.')[0]}.`,
    `It specifically handles: ${relevantUseCase.charAt(0).toLowerCase() + relevantUseCase.slice(1)}.`,
    `Built around one problem: ${relevantUseCase.charAt(0).toLowerCase() + relevantUseCase.slice(1)}.`,
  ];

  const closers = [
    `Key result for teams like yours: ${relevantBenefit.charAt(0).toLowerCase() + relevantBenefit.slice(1)}.`,
    `Teams using it are seeing: ${relevantBenefit.charAt(0).toLowerCase() + relevantBenefit.slice(1)}.`,
    `Main outcome: ${relevantBenefit.charAt(0).toLowerCase() + relevantBenefit.slice(1)}.`,
  ];

  return `${pickRandom(openers)}\n\n${pickRandom(connectors)}\n\n${pickRandom(closers)}`;
}

function isProductRelevant(tweetContent: string, product: ProductContext): boolean {
  const lower = tweetContent.toLowerCase();
  const combined = `${product.description} ${product.benefits} ${product.useCases} ${product.targetAudience}`.toLowerCase();
  const productKeywords = combined
    .split(/[\s,.\n]+/)
    .filter((w) => w.length > 4)
    .slice(0, 60);

  const matches = productKeywords.filter((kw) => lower.includes(kw));
  return matches.length >= 2;
}

export function generateReplyWithContext(tweet: Tweet, product?: ProductContext): string {
  if (product && isProductRelevant(tweet.content, product)) {
    return buildDynamicProductReply(tweet, product);
  }

  const category = detectTweetCategory(tweet.content);
  const templates = REPLY_TEMPLATES[category];
  return pickRandom(templates);
}

// Legacy export kept for compatibility
export function generateReply(tweet: Tweet): string {
  return generateReplyWithContext(tweet);
}

const VIRAL_POST_TEMPLATES: Record<string, string[]> = {
  churn: [
    "Hot take: most SaaS churn is an onboarding failure, not a product failure.\n\nUsers who churn in week 1 never found their aha moment. Users who churn in month 3 never built the habit.\n\nFix onboarding → fix churn. It's almost always that simple.",
    "The #1 thing I'd change about SaaS onboarding culture:\n\nStop teaching users your product. Start delivering their first result.\n\nUsers don't want to learn. They want outcomes. Every extra step before value = churn risk.",
    "Unpopular opinion: a short onboarding with high activation beats a thorough onboarding with low completion every time.\n\nGet users to value in <5 minutes. Everything else is secondary.",
  ],
  retention: [
    "The retention metric most SaaS founders ignore: Day 1 to Day 7 drop-off.\n\nIf users come back in the first week, they're 3x more likely to stick for 3 months.\n\nYour D7 retention rate is the best predictor of long-term success you have.",
    "Something I tell every SaaS founder:\n\nInterview your power users more than your churned users.\n\nChurned users tell you what went wrong. Power users tell you what to build more of.",
    "Retention rule of thumb:\n\n• D1 drop-off = value prop problem\n• D7 drop-off = onboarding problem\n• D30 drop-off = habit formation problem\n\nKnow which problem you're solving before you build anything.",
  ],
  growth: [
    "The SaaS growth playbook that still works in 2024:\n\n1. Pick one ICP, nail them completely\n2. Get 10 customers to love you\n3. Document exactly what made them successful\n4. Replicate that for the next 100\n\nEverything else is noise.",
    "Founders ask me: what's the fastest growth lever?\n\nEvery time, the answer is the same:\n\nTalk to your customers more.\n\nNot surveys. Not NPS. Actual 30-minute conversations. Weekly, forever.",
    "Cold truth about B2B growth:\n\nYour best sales channel is a happy customer talking to their network.\n\nAre you systematically creating happy customers? Or are you adding more acquisition channels?",
  ],
  product: [
    "The best product insight you'll ever get:\n\nWatch 5 users try to use your product without helping them.\n\nDon't explain. Don't guide. Just watch.\n\nYou'll see exactly what to fix in 45 minutes.",
    "Feature requests are usually wrong. The problem behind them is almost always right.\n\nWhen a user asks for X, ask 'why do you want that?' three times.\n\nThe 3rd answer is the real problem worth solving.",
    "Ruthless prioritization framework I use:\n\nWill this make users successful faster?\n\nIf yes → ship it.\nIf no → backlog.\n\nMost things go in the backlog. That's the point.",
  ],
  founder: [
    "Thing no one tells first-time founders:\n\nYou'll spend years building the wrong thing with confidence.\n\nThat confidence is necessary. The sooner you add customer feedback loops, the sooner you correct course.",
    "The unsexy truth about successful startups:\n\nThey talked to customers constantly, iterated based on what they learned, and shipped faster than anyone thought possible.\n\nNo magic. Just relentless iteration.",
    "Founder mode is great. But customer mode is better.\n\nBook 2 customer calls this week. Listen more than you talk.\n\nYour product roadmap will write itself.",
  ],
  general: [
    "Three things I'd tell every SaaS founder:\n\n1. Ship faster than you're comfortable with\n2. Talk to customers more than feels necessary\n3. Measure outcomes, not output\n\nEverything else is secondary.",
    "The best startup advice I ever got:\n\n'Stop optimizing for the pitch. Start optimizing for the product.'\n\nInvestors can smell founders who are pitching instead of building.",
    "Controversial SaaS opinion:\n\nMost founders should talk to 5 more customers before writing a single line of code.\n\nThe best features come from customer problems, not founder intuition.",
  ],
};

export function generateViralPost(context?: string): string {
  const category = context ? detectTweetCategory(context) : "general";
  const templates = VIRAL_POST_TEMPLATES[category] || VIRAL_POST_TEMPLATES.general;
  return pickRandom(templates);
}

const CONVERSATION_CONTINUATIONS = [
  "Great question — happy to dive deeper. What specific part are you most focused on right now?",
  "Glad this resonated! What's the biggest challenge you're hitting with this?",
  "Totally. What stage are you at — pre-revenue, early traction, or scaling?",
  "Makes sense. What have you already tried? Would help me give you a more specific answer.",
  "Good point. What's your current setup look like? Happy to give more targeted advice.",
  "Appreciate you sharing that. What does your retention curve look like week-over-week?",
  "Exactly — the details matter a lot here. What does your ICP look like?",
  "That's a really common friction point. How long have you been seeing this pattern?",
  "Agree. What's the one metric you're most trying to move right now?",
  "Happy to help you think through it. What's your biggest constraint — time, money, or team bandwidth?",
];

export function generateConversationReply(replyContent: string, originalContext?: string): string {
  const combined = `${replyContent} ${originalContext || ""}`;
  const category = detectTweetCategory(combined);

  if (category !== "general") {
    const templates = REPLY_TEMPLATES[category];
    return pickRandom(templates);
  }

  return pickRandom(CONVERSATION_CONTINUATIONS);
}
