import { connectDatabase } from "./config/db.js";

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      await connectDatabase();
      const { createApp } = await import("./app-factory.js");
      return createApp();
    })().catch((error) => {
      appPromise = undefined;
      throw error;
    });
  }

  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}