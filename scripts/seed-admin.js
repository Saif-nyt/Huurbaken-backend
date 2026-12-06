/**
 * Creates (or promotes) the first administrator.
 *
 * Usage:
 *   npm run seed:admin
 *
 * Reads ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME from the environment
 * (loaded from .env). No credentials are hardcoded and there is no public
 * registration route in the application.
 */
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { env } from "../src/config/env.js";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Huurbaken Admin";

  if (!email || !password) {
    console.error(
      "ADMIN_EMAIL and ADMIN_PASSWORD must be set (see .env.example).",
    );
    process.exitCode = 1;
    return;
  }

  if (password.length < 10) {
    console.error("ADMIN_PASSWORD must be at least 10 characters long.");
    process.exitCode = 1;
    return;
  }

  await connectDatabase();
  const { auth } = await import("../src/lib/auth.js");
  const users = mongoose.connection.getClient().db(env.mongoDbName).collection("user");

  let created = false;
  try {
    await auth.api.signUpEmail({ body: { email, password, name } });
    created = true;
  } catch (error) {
    const existing = await users.findOne({ email });
    if (!existing) {
      throw error;
    }
  }

  await users.updateOne(
    { email },
    { $set: { role: "admin", emailVerified: true, updatedAt: new Date() } },
  );

  console.log(
    `Administrator ${created ? "created" : "promoted (already existed)"}: ${email}`,
  );
}

main()
  .catch((error) => {
    console.error("Admin seed failed:", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });