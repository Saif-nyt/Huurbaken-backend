import { connectDatabase, disconnectDatabase } from "./config/db.js";
import { env } from "./config/env.js";

async function start() {
  await connectDatabase();

  // Import the app after the database is ready so Better Auth creates its
  // adapter (and indexes) against a live connection.
  const { createApp } = await import("./app-factory.js");
  const app = createApp();

  const server = app.listen(env.port, () => {
    console.log(`Huurbaken API listening on ${env.authUrl} (port ${env.port})`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} received — shutting down.`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((error) => {
  console.error("Failed to start the API:", error);
  process.exit(1);
});