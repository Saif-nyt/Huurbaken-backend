import "dotenv/config";

const required = ["MONGODB_URI", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  console.error(
    `Missing required environment variables: ${missing.join(", ")}. See .env.example.`,
  );
  process.exit(1);
}

const authUrl = process.env.BETTER_AUTH_URL.replace(/\/$/, "");
const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI,
  mongoDbName: process.env.MONGODB_DB || "huurbaken",
  authSecret: process.env.BETTER_AUTH_SECRET,
  authUrl,
  frontendUrl,
};