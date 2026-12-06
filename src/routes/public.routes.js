import { Router } from "express";
import { createContactMessage } from "../controllers/contact.controller.js";
import { createInquiry } from "../controllers/inquiry.controller.js";
import { attachValidatedImages } from "../middleware/images.js";
import {
  contactLimiter,
  inquiryLimiter,
} from "../middleware/rateLimit.js";
import { acceptEnquiryImages } from "../middleware/upload.js";
import { validateBody } from "../middleware/validate.js";
import { contactSchema } from "../validators/contact.js";
import { enquirySchema } from "../validators/enquiry.js";

const router = Router();

router.post(
  "/inquiries",
  inquiryLimiter,
  acceptEnquiryImages,
  validateBody(enquirySchema),
  attachValidatedImages,
  createInquiry,
);

router.post(
  "/contact",
  contactLimiter,
  validateBody(contactSchema),
  createContactMessage,
);

export default router;