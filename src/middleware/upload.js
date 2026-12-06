import multer from "multer";
import { fail } from "../lib/http.js";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // Keep below Vercel's request limit.
export const MAX_TOTAL_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_IMAGE_COUNT = 5; // per enquiry

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGE_COUNT },
});

const accept = upload.array("images", MAX_IMAGE_COUNT);

/**
 * Parses `multipart/form-data` bodies, putting every `images` part in memory.
 * Non-multipart requests (plain JSON) pass through untouched, so the existing
 * JSON flow keeps working.
 */
export function acceptEnquiryImages(req, res, next) {
  accept(req, res, (error) => {
    if (!error) {
      const totalBytes = (req.files ?? []).reduce(
        (total, file) => total + file.size,
        0,
      );
      if (totalBytes > MAX_TOTAL_IMAGE_BYTES) {
        return fail(
          res,
          413,
          "TOTAL_UPLOAD_TOO_LARGE",
          `All images together must be ${MAX_TOTAL_IMAGE_BYTES / (1024 * 1024)} MB or smaller.`,
        );
      }
      return next();
    }

    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        return fail(
          res,
          413,
          "FILE_TOO_LARGE",
          `Each image must be ${MAX_IMAGE_BYTES / (1024 * 1024)} MB or smaller.`,
        );
      }
      if (
        error.code === "LIMIT_FILE_COUNT" ||
        error.code === "LIMIT_UNEXPECTED_FILE"
      ) {
        return fail(
          res,
          422,
          "TOO_MANY_FILES",
          `You can upload at most ${MAX_IMAGE_COUNT} images.`,
        );
      }
    }

    return next(error);
  });
}
