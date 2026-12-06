import { fileTypeFromBuffer } from "file-type";
import { fail } from "../lib/http.js";

// Content type -> canonical stored extension. Extensions and client-declared
// mimetypes are never trusted; only the magic bytes matter.
const ALLOWED_TYPES = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
]);

/**
 * Sniffs every uploaded image by content. Rejects the whole request (before
 * anything is written to storage) if any part is not a real JPEG/PNG/WebP.
 * Populates `req.uploadedImages` with buffer + detected metadata.
 */
export async function attachValidatedImages(req, res, next) {
  const files = Array.isArray(req.files) ? req.files : [];

  if (files.length === 0) {
    req.uploadedImages = [];
    return next();
  }

  const images = [];
  for (const file of files) {
    let detected;
    try {
      detected = await fileTypeFromBuffer(file.buffer);
    } catch {
      detected = undefined;
    }

    if (!detected || !ALLOWED_TYPES.has(detected.mime)) {
      return fail(
        res,
        422,
        "UNSUPPORTED_FILE_TYPE",
        "Only JPEG, PNG or WebP images are allowed.",
      );
    }

    images.push({
      buffer: file.buffer,
      format: ALLOWED_TYPES.get(detected.mime),
      mime: detected.mime,
      size: file.buffer.length,
      originalName: file.originalname,
    });
  }

  req.uploadedImages = images;
  return next();
}
