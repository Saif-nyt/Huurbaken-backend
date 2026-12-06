import { env } from "../../config/env.js";
import { cloudinaryDriver } from "./cloudinary.js";
import { localDriver } from "./local.js";

const drivers = {
  local: localDriver,
  cloudinary: cloudinaryDriver,
};

export function getStorageDriver(provider) {
  if (typeof provider !== "string" || !Object.hasOwn(drivers, provider)) {
    return null;
  }
  return drivers[provider];
}

const driver = getStorageDriver(env.storageDriver);

if (!driver) {
  throw new Error(`Unknown STORAGE_DRIVER "${env.storageDriver}".`);
}

/**
 * Single storage façade used by the application. `driver` names the active
 * backend; `signedUrl` only exists for remote drivers.
 */
export const storage = {
  driver: driver.name,
  save: (buffer, meta) => driver.save(buffer, meta),
  open: (key, meta) => driver.open(key, meta),
  remove: (key, meta) => driver.remove(key, meta),
  ...(typeof driver.signedUrl === "function"
    ? { signedUrl: (key, options) => driver.signedUrl(key, options) }
    : {}),
};

export default storage;
