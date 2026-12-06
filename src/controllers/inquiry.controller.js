import { asyncHandler, ok } from "../lib/http.js";
import { generateReference } from "../lib/reference.js";
import { storage } from "../lib/storage/index.js";
import { connectDatabase } from "../config/db.js";
import Enquiry from "../models/Enquiry.js";

export const createInquiry = asyncHandler(async (req, res) => {
  const data = req.validated;
  const uploaded = req.uploadedImages ?? [];

  // Honeypot: respond as if accepted, but persist nothing and never touch
  // storage (the file buffers stay in memory and are discarded).
  if (data.honeypot && data.honeypot.trim() !== "") {
    return ok(res, { reference: generateReference() }, 201);
  }

  const images = [];
  const savedKeys = [];

  try {
    for (const file of uploaded) {
      const stored = await storage.save(file.buffer, {
        format: file.format,
        mime: file.mime,
        originalName: file.originalName,
      });

      savedKeys.push(stored.key);
      images.push({
        provider: stored.provider,
        key: stored.key,
        format: stored.format || file.format,
        size: stored.size ?? file.size,
        originalName: file.originalName,
        width: stored.width,
        height: stored.height,
      });
    }

    const payload = {
      reference: generateReference(),
      propertyType: data.propertyType,
      address: data.address,
      postalCode: data.postalCode,
      city: data.city,
      federalState: data.federalState,
      country: data.country,
      units: data.units,
      livingArea: data.livingArea,
      plotArea: data.plotArea,
      constructionYear: data.constructionYear,
      occupancy: data.occupancy,
      condition: data.condition,
      tenantInfo: data.tenantInfo,
      timeframe: data.timeframe,
      priceExpectation: data.priceExpectation,
      message: data.message,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      phone: data.phone,
      contactMethod: data.contactMethod,
      privacyAccepted: data.privacyAccepted,
      language: data.language,
      status: "new",
      images,
    };

    await connectDatabase();

    let enquiry = null;
    for (let attempt = 0; attempt < 3 && !enquiry; attempt += 1) {
      try {
        enquiry = await Enquiry.create(payload);
      } catch (error) {
        const duplicate = error?.code === 11000;
        if (duplicate && attempt < 2) {
          payload.reference = generateReference();
          continue;
        }
        throw error;
      }
    }

    if (!enquiry) {
      throw new Error("The enquiry could not be created.");
    }

    // Only the public reference is returned; never the Mongo id.
    return ok(res, { reference: enquiry.reference }, 201);
  } catch (error) {
    // Roll back anything already written so a failed request leaves no orphans.
    await Promise.allSettled(savedKeys.map((key) => storage.remove(key)));
    throw error;
  }
});
