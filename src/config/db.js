import mongoose from "mongoose";
import { MongoClient } from "mongodb";
import ContactMessage from "../models/ContactMessage.js";
import Enquiry from "../models/Enquiry.js";
import { env } from "./env.js";

// Better Auth's MongoDB adapter expects a native driver Db instance. A separate
// client keeps that path independent from Mongoose's connection lifecycle.
export const authMongoClient = new MongoClient(env.mongoUri);
export const authDb = authMongoClient.db(env.mongoDbName);

let connectionPromise;
let authClientConnected = false;

export function connectDatabase() {
  if (connectionPromise) return connectionPromise;

  connectionPromise = (async () => {
    const needsMongooseConnection = mongoose.connection.readyState !== 1;
    const connections = [];

    if (needsMongooseConnection) {
      connections.push(
        mongoose.connect(env.mongoUri, { dbName: env.mongoDbName }),
      );
    }
    if (!authClientConnected) {
      connections.push(
        authMongoClient.connect().then(() => {
          authClientConnected = true;
        }),
      );
    }

    await Promise.all(connections);
    await Promise.all([Enquiry.init(), ContactMessage.init()]);

    if (needsMongooseConnection) {
      // Rebuild/verify indexes when a serverless instance reconnects.
      console.log(`MongoDB connected (database: ${env.mongoDbName})`);
    }
  })().finally(() => {
    connectionPromise = undefined;
  });

  return connectionPromise;
}

export async function disconnectDatabase() {
  await Promise.allSettled([
    mongoose.disconnect(),
    authMongoClient.close(),
  ]);
  authClientConnected = false;
}
