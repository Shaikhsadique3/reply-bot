import app from "./app";
import { logger } from "./lib/logger";
import { ensureSchema } from "@workspace/db/migrate";
import { db } from "@workspace/db";
import { automationConfigTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { startEngine } from "./automation/automationEngine";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function autoResumeEngine() {
  try {
    const configs = await db.select().from(automationConfigTable).where(eq(automationConfigTable.id, 1)).limit(1);
    const config = configs[0];
    if (config?.isRunning) {
      logger.info("Auto-resuming automation engine (was running before restart)");
      const result = await startEngine();
      logger.info({ result }, "Engine auto-resume result");
    }
  } catch (err) {
    logger.error({ err }, "Failed to auto-resume engine on startup");
  }
}

async function startServer() {
  try {
    await ensureSchema();
    logger.info("Database schema ready");
  } catch (err) {
    logger.error({ err }, "Database schema setup failed — tables may be missing. Continuing anyway.");
  }

  app.listen(port, async (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");

    // Auto-resume engine after a short delay to let the server settle
    setTimeout(autoResumeEngine, 5000);
  });
}

startServer();
