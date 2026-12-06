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

// --- Storage configuration -------------------------------------------------
// `local` writes to disk and is only safe for development / single-host setups.
// Production MUST use a remote driver (`cloudinary`) so uploads are private and
// survive redeploys.
const VALID_STORAGE_DRIVERS = ["local", "cloudinary"];
const storageDriver = process.env.STORAGE_DRIVER || "local";

if (!VALID_STORAGE_DRIVERS.includes(storageDriver)) {
  throw new Error(
    `Invalid STORAGE_DRIVER "${storageDriver}". Use one of: ${VALID_STORAGE_DRIVERS.join(", ")}.`,
  );
}

if (process.env.NODE_ENV === "production" && storageDriver === "local") {
  throw new Error(
    "STORAGE_DRIVER=local is not allowed when NODE_ENV=production. Set STORAGE_DRIVER=cloudinary.",
  );
}

const cloudinary = {
  cloudName: process.env.CLOUDINARY_CLOUD_NAME,
  apiKey: process.env.CLOUDINARY_API_KEY,
  apiSecret: process.env.CLOUDINARY_API_SECRET,
};

if (storageDriver === "cloudinary") {
  const missingCloudinary = [
    "CLOUDINARY_CLOUD_NAME",
    "CLOUDINARY_API_KEY",
    "CLOUDINARY_API_SECRET",
  ].filter((key) => !process.env[key]);

  if (missingCloudinary.length > 0) {
    throw new Error(
      `STORAGE_DRIVER=cloudinary requires: ${missingCloudinary.join(", ")}. See .env.example.`,
    );
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT || 4000),
  mongoUri: process.env.MONGODB_URI,
  mongoDbName: process.env.MONGODB_DB || "huurbaken",
  authSecret: process.env.BETTER_AUTH_SECRET,
  authUrl,
  frontendUrl,
  storageDriver,
  cloudinary,
};