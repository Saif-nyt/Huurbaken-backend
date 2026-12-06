export function ok(res, data, status = 200) {
  return res.status(status).json({ data });
}

export function fail(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

/** Wraps async route handlers so rejected promises reach the error middleware. */
export function asyncHandler(handler) {
  return (req, res, next) =>
    Promise.resolve(handler(req, res, next)).catch(next);
}