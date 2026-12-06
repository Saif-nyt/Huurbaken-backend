import { asyncHandler, ok } from "../lib/http.js";
import ContactMessage from "../models/ContactMessage.js";

export const createContactMessage = asyncHandler(async (req, res) => {
  await ContactMessage.create({ ...req.validated });
  return ok(res, { received: true }, 201);
});