import { openai } from "@workspace/integrations-openai-ai-server";
import { Tweet } from "./tweetFilter";

export interface ProductContext {
  name: string;
  description: string;
  benefits: string;
  useCases: string;
  targetAudience: string;
}

// Fallback templates used when AI call fails
const FALLBACK_TEMPLATES = [
  "This hits on something really important. What's been the biggest challenge you've run into with this so far?",
  "Solid perspective. What's driving this for you right now — is this something you're actively working through?",
  "Really resonates. What does your current approach to this look like?",
  "Good take. What's the one thing you'd change about this if you could start fresh?",
  "Worth exploring further. What stage are you at with this — just thinking it through, or actively working on it?",
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

const SYSTEM_PROMPT = `You are a thoughtful SaaS founder and operator who engages genuinely on X (Twitter).
Your replies are:
- Always directly relevant to the specific tweet you're replying to
- Conversational, natural, and human-sounding (never corporate or robotic)
- Concise: 1–3 sentences max, no hashtags, no emojis unless they fit naturally
- Adding value: insight, a follow-up question, or a useful perspective — never generic praise
- Written in first person, like a peer talking to another founder

You never start a reply with "Great post!", "Love this!", "Totally agree!", or similar empty openers.
You never use phrases like "As a founder..." or "In the SaaS space...".
You respond to what was actually said — you quote or paraphrase the specific point you're reacting to.`;

async function callAI(prompt: string, systemPrompt: string): Promise<string> {
  const response = await openai.chat.completions.create({
    model: "gpt-5-mini",
    max_completion_tokens: 200,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: prompt },
    ],
  });
  return response.choices[0]?.message?.content?.trim() ?? "";
}

export async function generateReplyWithContext(tweet: Tweet, product?: ProductContext): Promise<string> {
  try {
    let prompt: string;

    if (product) {
      prompt = `Tweet by @${tweet.author}:
"${tweet.content}"

Generate a reply that:
1. Responds directly and specifically to what this tweet is saying
2. If naturally relevant, briefly mention ${product.name} (${product.description.split('.')[0]}) — but ONLY if it genuinely fits the context of the tweet. If it doesn't fit naturally, don't mention it at all.
3. Feels human and conversational, not promotional

Reply (1–3 sentences only, no hashtags):`;
    } else {
      prompt = `Tweet by @${tweet.author}:
"${tweet.content}"

Generate a reply that directly engages with what this specific tweet is saying. React to the actual content — the specific point, question, or idea being expressed. Add a useful insight, a relevant follow-up question, or a complementary perspective.

Reply (1–3 sentences only, no hashtags):`;
    }

    const reply = await callAI(prompt, SYSTEM_PROMPT);
    if (reply && reply.length > 10) {
      return reply;
    }
  } catch (err) {
    // AI call failed — use fallback
  }

  return pickRandom(FALLBACK_TEMPLATES);
}

export async function generateConversationReply(replyContent: string, originalContext?: string): Promise<string> {
  try {
    const contextSection = originalContext
      ? `\nConversation context:\n${originalContext}\n`
      : "";

    const prompt = `Someone replied to your tweet on X.${contextSection}
Their message: "${replyContent}"

Generate a natural, engaging reply that continues the conversation. Ask a follow-up question or add a useful insight based on what they said.

Reply (1–3 sentences only, no hashtags):`;

    const reply = await callAI(prompt, SYSTEM_PROMPT);
    if (reply && reply.length > 10) {
      return reply;
    }
  } catch (err) {
    // AI call failed — use fallback
  }

  const CONVERSATION_FALLBACKS = [
    "Great question — happy to dive deeper. What specific part are you most focused on right now?",
    "Glad this resonated! What's the biggest challenge you're hitting with this?",
    "Makes sense. What have you already tried? Would help me give you a more specific answer.",
    "That's a really common friction point. How long have you been seeing this pattern?",
    "Agree. What's the one metric you're most trying to move right now?",
  ];
  return pickRandom(CONVERSATION_FALLBACKS);
}

export async function generateViralPost(context?: string): Promise<string> {
  try {
    const prompt = context
      ? `A tweet about this topic is going viral: "${context.slice(0, 300)}"

Write an original thought leadership tweet (not a reply) inspired by this topic. It should be insightful, specific, and valuable for SaaS founders. Use a punchy opening line. Can be multi-paragraph with line breaks. No hashtags.

Tweet (max 280 chars):`
      : `Write a punchy, insightful original tweet for SaaS founders. Make it specific and actionable, not generic. No hashtags.

Tweet (max 280 chars):`;

    const reply = await callAI(prompt, SYSTEM_PROMPT);
    if (reply && reply.length > 10) {
      return reply;
    }
  } catch (err) {
    // fallback
  }

  const VIRAL_FALLBACKS = [
    "Three things I'd tell every SaaS founder:\n\n1. Ship faster than you're comfortable with\n2. Talk to customers more than feels necessary\n3. Measure outcomes, not output\n\nEverything else is secondary.",
    "The unsexy truth about successful startups:\n\nThey talked to customers constantly, iterated based on what they learned, and shipped faster than anyone thought possible.\n\nNo magic. Just relentless iteration.",
    "Hot take: most SaaS churn is an onboarding failure, not a product failure.\n\nUsers who churn in week 1 never found their aha moment.\n\nFix onboarding → fix churn.",
  ];
  return pickRandom(VIRAL_FALLBACKS);
}

// Legacy sync export kept for compatibility — wraps async in a fallback
export function generateReply(tweet: Tweet): string {
  return pickRandom(FALLBACK_TEMPLATES);
}
