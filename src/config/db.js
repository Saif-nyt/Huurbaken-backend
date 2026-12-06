import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import ContactMessage from "../models/ContactMessage.js";
import Enquiry from "../models/Enquiry.js";
import { env } from "./env.js";

// Better Auth's MongoDB adapter expects a native driver Db instance. A separate
// client keeps that path independent from Mongoose's connection lifecycle.
export const authMongoClient = new MongoClient(env.mongoUri);
export const authDb = authMongoClient.db(env.mongoDbName);

export async function connectDatabase() {
  await Promise.all([
    mongoose.connect(env.mongoUri, { dbName: env.mongoDbName }),
    authMongoClient.connect(),
  ]);

  // Build the Mongoose indexes declaratively on startup.
  await Promise.all([Enquiry.init(), ContactMessage.init()]);

  console.log(`MongoDB connected (database: ${env.mongoDbName})`);
}

export async function disconnectDatabase() {
  await Promise.allSettled([
    mongoose.disconnect(),
    authMongoClient.close(),
  ]);
}