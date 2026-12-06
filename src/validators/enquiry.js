import { z } from "zod";
import {
  CONDITIONS,
  CONTACT_METHODS,
  LANGUAGES,
  OCCUPANCIES,
  PROPERTY_TYPES,
  STATUSES,
  TIMEFRAMES,
} from "../lib/constants.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+()\d\s./-]{6,40}$/;
const POSTAL_REGEX = /^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(200)
  .regex(EMAIL_REGEX, "Invalid email address");

const phone = z
  .string()
  .trim()
  .max(40)
  .regex(PHONE_REGEX, "Invalid phone number");

// JSON sends a real boolean; multipart/form-data sends strings such as
// "true" or "on". Normalise both while still requiring an affirmative value.
function toBooleanFlag(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "on", "1", "yes"].includes(normalized)) return true;
    if (["false", "off", "0", "no", ""].includes(normalized)) return false;
  }
  return value;
}

export const enquirySchema = z.object({
  propertyType: z.enum(PROPERTY_TYPES),
  address: z.string().trim().min(3).max(200),
  postalCode: z.string().trim().max(10).regex(POSTAL_REGEX, "Invalid postal code"),
  city: z.string().trim().min(2).max(120),
  federalState: z.string().trim().max(120).optional(),
  country: z.string().trim().min(2).max(120),

  units: z.coerce.number().int().min(0).max(2000).optional(),
  livingArea: z.coerce.number().min(0).max(1_000_000).optional(),
  plotArea: z.coerce.number().min(0).max(10_000_000).optional(),
  constructionYear: z.coerce.number().int().min(1500).max(2100).optional(),
  occupancy: z.enum(OCCUPANCIES),
  condition: z.enum(CONDITIONS),
  tenantInfo: z.string().trim().max(1000).optional(),
  timeframe: z.enum(TIMEFRAMES).optional(),
  priceExpectation: z.coerce.number().min(0).max(1_000_000_000_000).optional(),
  message: z.string().trim().max(2000).optional(),

  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email,
  phone,
  contactMethod: z.enum(CONTACT_METHODS).optional(),
  privacyAccepted: z.preprocess(toBooleanFlag, z.literal(true)),

  language: z.enum(LANGUAGES),
  honeypot: z.string().max(200).optional(),
});

export const statusUpdateSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string().trim().max(1000).optional(),
});

export const noteCreateSchema = z.object({
  text: z.string().trim().min(1, "Note cannot be empty").max(1000),
});

// Status is deliberately excluded: every transition must go through the
// dedicated status endpoint so it writes an audit-trail entry.
export const adminUpdateSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80).optional(),
    lastName: z.string().trim().min(1).max(80).optional(),
    email: email.optional(),
    phone: phone.optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "No fields to update",
  });