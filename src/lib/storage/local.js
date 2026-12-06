import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Repository-root storage/ directory (this file lives in src/lib/storage/).
const STORAGE_ROOT = fileURLToPath(new URL("../../../storage/", import.meta.url));
const PRIVATE_DIR = path.join(STORAGE_ROOT, "private");

// Only the formats accepted by the enquiry upload may ever reach storage.
const CONTENT_TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function contentTypeFor(key) {
  const ext = path.extname(key).slice(1).toLowerCase();
  return CONTENT_TYPES[ext] || "application/octet-stream";
}

/** Resolve a storage key to an absolute path, refusing path traversal. */
function resolveKey(key) {
  if (typeof key !== "string" || key.length === 0) {
    throw new Error("Invalid storage key.");
  }
  const root = path.resolve(STORAGE_ROOT) + path.sep;
  const absolute = path.resolve(STORAGE_ROOT, key);
  if (!absolute.startsWith(root)) {
    throw new Error("Invalid storage key.");
  }
  return absolute;
}

/**
 * Development / single-host driver. Files live under storage/private/ and are
 * NEVER served statically — they are only reachable through the authenticated
 * admin delivery endpoint.
 */
export const localDriver = {
  name: "local",

  async save(buffer, meta = {}) {
    await mkdir(PRIVATE_DIR, { recursive: true });
    const rawExt = typeof meta.format === "string" ? meta.format : "bin";
    const ext = rawExt.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
    const key = path.join("private", `${randomUUID()}.${ext}`);
    await writeFile(resolveKey(key), buffer);
    return { provider: "local", key };
  },

  async open(key) {
    const absolute = resolveKey(key);
    await stat(absolute); // surfaces ENOENT for a missing file
    return {
      stream: createReadStream(absolute),
      contentType: contentTypeFor(key),
    };
  },

  async remove(key) {
    await rm(resolveKey(key), { force: true });
  },
};
