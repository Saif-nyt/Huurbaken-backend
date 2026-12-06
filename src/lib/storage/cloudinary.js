import { v2 as cloudinary } from "cloudinary";
import { env } from "../../config/env.js";

if (env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

const FOLDER = "huurbaken/enquiries";

/**
 * Production driver. Assets are uploaded as private resources so they are not
 * publicly reachable; delivery is only possible through a short-lived signed
 * URL minted on demand by the authenticated admin endpoint.
 */
export const cloudinaryDriver = {
  name: "cloudinary",

  async save(buffer, meta = {}) {
    const mime = typeof meta.mime === "string" ? meta.mime : "application/octet-stream";
    const dataUri = `data:${mime};base64,${buffer.toString("base64")}`;
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: FOLDER,
      resource_type: "image",
      type: "private",
      overwrite: false,
    });
    return {
      provider: "cloudinary",
      key: result.public_id,
      format: result.format,
      size: result.bytes,
      width: result.width,
      height: result.height,
    };
  },

  signedUrl(key, { expiresInSeconds = 60, format } = {}) {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    return cloudinary.utils.private_download_url(key, format, {
      resource_type: "image",
      type: "private",
      expires_at: expiresAt,
    });
  },

  async remove(key) {
    await cloudinary.uploader.destroy(key, {
      resource_type: "image",
      type: "private",
      invalidate: true,
    });
  },
};
