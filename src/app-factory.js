import { createRequire } from "node:module";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import morgan from "morgan";
import { toNodeHandler } from "better-auth/node";
import { env } from "./config/env.js";
import { auth } from "./lib/auth.js";
import { ok } from "./lib/http.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { adminLimiter, authLimiter } from "./middleware/rateLimit.js";
import adminRoutes from "./routes/admin.routes.js";
import publicRoutes from "./routes/public.routes.js";

const { version } = createRequire(import.meta.url)("../package.json");

export function createApp() {
  const app = express();

  if (env.isProd) app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin: env.frontendUrl,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );

  // Tight limits only on the credential endpoints; session reads stay open.
  app.use("/api/auth/sign-in/email", authLimiter);
  app.use("/api/auth/sign-up/email", authLimiter);

  // Better Auth must be mounted before the JSON body parser.
  app.all("/api/auth/{*splat}", toNodeHandler(auth));

  app.use(express.json({ limit: "32kb" }));
  app.use(morgan(env.isProd ? "combined" : "dev"));

  // Friendly root so opening the API origin in a browser is not a bare 404.
  app.get("/", (_req, res) =>
    ok(res, {
      name: "Huurbaken API",
      version,
      status: "ok",
      health: "/api/health",
      endpoints: {
        health: "GET /api/health",
        public: [
          "POST /api/inquiries",
          "GET /api/inquiries/current",
          "DELETE /api/inquiries/current",
          "POST /api/contact",
        ],
        auth: "ALL /api/auth/*",
        admin: [
          "GET /api/admin/stats",
          "GET /api/admin/inquiries",
          "GET /api/admin/inquiries/:id",
          "PATCH /api/admin/inquiries/:id/status",
          "POST /api/admin/inquiries/:id/notes",
          "PATCH /api/admin/inquiries/:id",
          "DELETE /api/admin/inquiries/:id",
        ],
      },
    }),
  );

  app.get("/api/health", (_req, res) =>
    ok(res, {
      status: "ok",
      uptime: Math.round(process.uptime()),
      database:
        mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    }),
  );

  app.use("/api", publicRoutes);
  app.use("/api/admin", adminLimiter, adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
