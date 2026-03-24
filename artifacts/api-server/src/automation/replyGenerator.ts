import { Tweet } from "./tweetFilter";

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

export function generateReplyWithContext(tweet: Tweet): string {
  const category = detectTweetCategory(tweet.content);
  const templates = REPLY_TEMPLATES[category];
  return pickRandom(templates);
}

// Legacy export kept for compatibility
export function generateReply(tweet: Tweet): string {
  return generateReplyWithContext(tweet);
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
