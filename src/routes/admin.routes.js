import { Router } from "express";
import {
  deleteInquiry,
  exportInquiries,
  getInquiry,
  getInquiryImage,
  getStats,
  listInquiries,
  updateInquiry,
  updateStatus,
} from "../controllers/admin.controller.js";
import { requireAdmin } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  adminUpdateSchema,
  statusUpdateSchema,
} from "../validators/enquiry.js";

const router = Router();

// Every route below is authenticated and limited to the administrator role.
router.use(requireAdmin);

router.get("/stats", getStats);
router.get("/inquiries/export", exportInquiries);
router.get("/inquiries", listInquiries);
router.get("/inquiries/:id/images/:imageId", getInquiryImage);
router.get("/inquiries/:id", getInquiry);
router.patch("/inquiries/:id/status", validateBody(statusUpdateSchema), updateStatus);
router.patch("/inquiries/:id", validateBody(adminUpdateSchema), updateInquiry);
router.delete("/inquiries/:id", deleteInquiry);

export default router;