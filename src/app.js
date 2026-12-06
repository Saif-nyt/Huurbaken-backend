import express from "express";
import { connectDatabase } from "./config/db.js";

let appPromise;
const app = express();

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

app.use(async (req, res, next) => {
  try {
    const backend = await getApp();
    return backend(req, res, next);
  } catch (error) {
    return next(error);
  }
});

export default app;