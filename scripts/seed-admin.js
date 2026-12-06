/**
 * Creates, promotes or resets the administrator account.
 *
 * Usage:
 *   npm run seed:admin                 # create / promote
 *   ADMIN_RESET=1 npm run seed:admin   # delete and recreate (resets password)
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
  const reset = process.env.ADMIN_RESET === "1";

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
  const db = mongoose.connection.getClient().db(env.mongoDbName);
  const users = db.collection("user");

  let created = false;
  try {
    await auth.api.signUpEmail({ body: { email, password, name } });
    created = true;
  } catch (error) {
    const existing = await users.findOne({ email });
    if (!existing) {
      throw error;
    }

    if (reset) {
      const userId = String(existing._id);
      await Promise.all([
        users.deleteOne({ _id: existing._id }),
        db.collection("account").deleteMany({ userId }),
        db.collection("session").deleteMany({ userId }),
      ]);
      await auth.api.signUpEmail({ body: { email, password, name } });
      created = true;
    }
  }

  await users.updateOne(
    { email },
    { $set: { role: "admin", emailVerified: true, updatedAt: new Date() } },
  );

  const action = created
    ? reset
      ? "reset"
      : "created"
    : "promoted (already existed; set ADMIN_RESET=1 to reset the password)";
  console.log(`Administrator ${action}: ${email}`);
}

main()
  .catch((error) => {
    console.error("Admin seed failed:", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });