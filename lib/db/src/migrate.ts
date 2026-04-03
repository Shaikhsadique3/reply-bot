import { pool } from "./index";

export async function ensureSchema(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS x_sessions (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_encrypted TEXT NOT NULL,
        cookies JSONB,
        session_valid BOOLEAN DEFAULT FALSE,
        last_login_at TIMESTAMP,
        x_username TEXT,
        x_display_name TEXT,
        x_avatar_url TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS automation_config (
        id SERIAL PRIMARY KEY,
        daily_reply_limit INTEGER DEFAULT 30,
        min_delay_minutes INTEGER DEFAULT 10,
        max_delay_minutes INTEGER DEFAULT 25,
        active_hours_start INTEGER DEFAULT 0,
        active_hours_end INTEGER DEFAULT 23,
        active_days JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb,
        is_running BOOLEAN DEFAULT FALSE,
        search_queries JSONB DEFAULT '["SaaS churn","onboarding problem","startup founder","metrics drop","user retention"]'::jsonb,
        telegram_bot_token TEXT,
        telegram_chat_id TEXT,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
      ALTER TABLE automation_config ADD COLUMN IF NOT EXISTS active_days JSONB DEFAULT '[0,1,2,3,4,5,6]'::jsonb;
      ALTER TABLE automation_config ADD COLUMN IF NOT EXISTS telegram_bot_token TEXT;
      ALTER TABLE automation_config ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT;

      CREATE TABLE IF NOT EXISTS reply_logs (
        id SERIAL PRIMARY KEY,
        tweet_id TEXT NOT NULL,
        tweet_author TEXT NOT NULL,
        tweet_content TEXT NOT NULL,
        reply_content TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        error_message TEXT,
        posted_at TIMESTAMP,
        our_reply_tweet_id TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );
      ALTER TABLE reply_logs ADD COLUMN IF NOT EXISTS our_reply_tweet_id TEXT;
      ALTER TABLE reply_logs ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'proactive';
      ALTER TABLE reply_logs ADD COLUMN IF NOT EXISTS tweet_url TEXT;

      CREATE TABLE IF NOT EXISTS daily_stats (
        id SERIAL PRIMARY KEY,
        date TEXT NOT NULL UNIQUE,
        replies_posted INTEGER DEFAULT 0,
        tweets_scanned INTEGER DEFAULT 0,
        errors_count INTEGER DEFAULT 0,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS original_posts (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        trigger_tweet_id TEXT,
        trigger_context TEXT,
        status TEXT NOT NULL DEFAULT 'posted',
        posted_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS product_profile (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        benefits TEXT NOT NULL,
        use_cases TEXT NOT NULL,
        target_audience TEXT NOT NULL,
        promotion_enabled BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log("[db-migrate] Database schema ensured — all tables exist");
  } catch (err) {
    console.error("[db-migrate] Failed to ensure database schema:", err);
    throw err;
  } finally {
    client.release();
  }
}
