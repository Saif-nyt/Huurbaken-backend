import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { authDb } from "../config/db.js";
import { env } from "../config/env.js";

/**
 * Better Auth is the only authentication system. There is no public
 * registration UI; administrators are provisioned with `npm run seed:admin`.
 * The role field cannot be set through the API (input: false).
 */
export const auth = betterAuth({
  appName: "Huurbaken",
  secret: env.authSecret,
  baseURL: env.authUrl,
  database: mongodbAdapter(authDb),
  trustedOrigins: [env.frontendUrl],
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    autoSignIn: false,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  ...(env.isProd
    ? {
        advanced: {
          defaultCookieAttributes: {
            sameSite: "none",
            secure: true,
          },
        },
      }
    : {}),
});