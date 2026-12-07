import { Router } from "express";
import { createContactMessage } from "../controllers/contact.controller.js";
import {
  clearCurrentInquiry,
  createInquiry,
  getCurrentInquiry,
} from "../controllers/inquiry.controller.js";
import {
  contactLimiter,
  inquiryLimiter,
} from "../middleware/rateLimit.js";
import { validateBody } from "../middleware/validate.js";
import { contactSchema } from "../validators/contact.js";
import { enquirySchema } from "../validators/enquiry.js";

const router = Router();

router.get("/inquiries/current", getCurrentInquiry);
router.delete("/inquiries/current", clearCurrentInquiry);

router.post(
  "/inquiries",
  inquiryLimiter,
  validateBody(enquirySchema),
  createInquiry,
);

router.post(
  "/contact",
  contactLimiter,
  validateBody(contactSchema),
  createContactMessage,
);

export default router;