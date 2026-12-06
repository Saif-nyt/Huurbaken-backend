import { z } from "zod";
import { LANGUAGES } from "../lib/constants.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const contactSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .regex(EMAIL_REGEX, "Invalid email address"),
  subject: z.string().trim().max(200).optional(),
  message: z.string().trim().min(5).max(3000),
  language: z.enum(LANGUAGES).optional(),
});