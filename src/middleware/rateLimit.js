import rateLimit from "express-rate-limit";

function limiter(windowMs, limit) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please try again later.",
      },
    },
  });
}

export const inquiryLimiter = limiter(15 * 60 * 1000, 8);
export const contactLimiter = limiter(15 * 60 * 1000, 6);
export const authLimiter = limiter(15 * 60 * 1000, 10);
export const adminLimiter = limiter(60 * 1000, 120);