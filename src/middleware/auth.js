import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";
import { fail } from "../lib/http.js";

/**
 * Every admin route must pass through this independently of any frontend
 * routing. It verifies the Better Auth session and the admin role server-side.
 */
export async function requireAdmin(req, res, next) {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      return fail(res, 401, "UNAUTHORIZED", "Authentication required.");
    }

    if (session.user.role !== "admin") {
      return fail(res, 403, "FORBIDDEN", "Administrator access required.");
    }

    req.admin = session.user;
    req.session = session.session;
    return next();
  } catch (error) {
    return next(error);
  }
}