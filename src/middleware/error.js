import { env } from "../config/env.js";
import { fail } from "../lib/http.js";

export function notFoundHandler(req, res) {
  return fail(
    res,
    404,
    "NOT_FOUND",
    `No API route matches ${req.method} ${req.originalUrl}. See GET / for the available endpoints.`,
  );
}

// Central error boundary. Internal details are logged, never returned.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let status =
    typeof error.status === "number" && error.status >= 400
      ? error.status
      : 500;
  let code = error.code || "SERVER_ERROR";
  let message = "The request could not be completed.";

  if (error.name === "CastError") {
    status = 404;
    code = "NOT_FOUND";
    message = "Resource not found.";
  } else if (error.code === 11000) {
    status = 409;
    code = "CONFLICT";
    message = "A record with these details already exists.";
  } else if (status < 500) {
    message = error.message || message;
  }

  if (status >= 500) {
    console.error("[api error]", error);
  }

  if (!env.isProd && status >= 500 && error.message) {
    message = error.message;
  }

  return fail(res, status, code, message);
}