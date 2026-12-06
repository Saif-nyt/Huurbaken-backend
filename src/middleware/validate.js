import { fail } from "../lib/http.js";

/** Parses the body with a Zod schema and exposes only the validated data. */
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const details = {};
      for (const issue of result.error.issues) {
        const key = issue.path.join(".") || "body";
        if (!details[key]) details[key] = issue.message;
      }
      return fail(
        res,
        422,
        "VALIDATION_ERROR",
        "Please check the submitted fields.",
        details,
      );
    }

    req.validated = result.data;
    return next();
  };
}