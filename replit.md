# Workspace

## Overview

pnpm workspace monorepo using TypeScript. X (Twitter) Founder Acquisition Engine — a fully automated backend system that logs in to X, searches relevant tweets from SaaS founders/builders, filters by high intent, generates contextual replies, and auto-posts them with human-like behavior.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Browser automation**: Playwright (headless Chromium)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   └── api-server/         # Express API server + automation engine
│       └── src/automation/ # Core automation modules
│           ├── automationEngine.ts   # Main loop, scheduling, orchestration
│           ├── browserAutomation.ts  # Playwright: login, search, post reply
│           ├── sessionManager.ts     # Encrypted credential & cookie storage
│           ├── tweetFilter.ts        # Smart filtering & ranking of tweets
│           └── replyGenerator.ts     # Context-aware reply template engine
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
│       └── src/schema/
│           └── automation.ts  # x_sessions, automation_config, reply_logs, daily_stats
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Automation Engine API

All endpoints under `/api/automation/`:

| Method | Path | Description |
|--------|------|-------------|
| POST | `/credentials` | Save X email/password (encrypted), triggers login |
| GET | `/session` | Check session status |
| POST | `/start` | Start automation engine |
| POST | `/stop` | Stop automation engine |
| GET | `/status` | Engine status + today's stats |
| GET | `/config` | Get config (limits, delays, search queries) |
| PUT | `/config` | Update config |
| GET | `/logs` | View reply logs |
| GET | `/stats` | View 30-day daily stats |

## Database Tables

- `x_sessions` — encrypted credentials, session cookies (one-time login)
- `automation_config` — daily limits, delay ranges, search queries
- `reply_logs` — every reply attempt with status (posted/failed)
- `daily_stats` — per-day count of replies, scanned tweets, errors

## Automation Flow

1. `POST /api/automation/credentials` — enter X email + password once
2. System logs in via headless browser, saves session cookies
3. `POST /api/automation/start` — begins the background loop:
   - Picks a search query randomly from configured list
   - Searches X for relevant tweets (headless browser)
   - Filters by SaaS/founder/high-intent keywords, excludes memes/viral/noise
   - Ranks by relevance score
   - Generates context-aware reply from templates
   - Posts reply with human-like typing and scrolling
   - Waits 10–25 minutes (random) before next cycle
   - 20% chance of random extra break (5–15 min) to mimic human behavior
   - Respects daily reply limit (default: 30/day)
4. All actions logged to DB, viewable via `/api/automation/logs`

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

- **Always typecheck from the root** — run `pnpm run typecheck`
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly`
- `pnpm --filter @workspace/api-server run dev` — dev server
- `pnpm --filter @workspace/db run push` — push DB schema changes
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client code
