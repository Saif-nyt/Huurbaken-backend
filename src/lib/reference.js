import { randomBytes } from "node:crypto";

/** Short, human-readable reference. Internal Mongo ids are never exposed. */
export function generateReference() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const stamp = `${String(now.getFullYear()).slice(-2)}${month}`;
  const random = randomBytes(4).toString("hex").toUpperCase();
  return `HB-${stamp}-${random}`;
}