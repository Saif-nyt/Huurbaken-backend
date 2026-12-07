import { createHash, randomBytes } from "node:crypto";
import { env } from "../config/env.js";
import { asyncHandler, ok } from "../lib/http.js";
import { generateReference } from "../lib/reference.js";
import { connectDatabase } from "../config/db.js";
import Enquiry from "../models/Enquiry.js";

const ACCESS_COOKIE = "huurbaken_enquiry_access";
const ACCESS_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? "none" : "lax",
  path: "/api/inquiries",
};

function hashAccessToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function getAccessToken(req) {
  const cookies = req.headers.cookie?.split(";") ?? [];
  const entry = cookies.find((cookie) =>
    cookie.trim().startsWith(`${ACCESS_COOKIE}=`),
  );
  return entry?.trim().slice(ACCESS_COOKIE.length + 1) || null;
}

function clearAccessCookie(res) {
  res.clearCookie(ACCESS_COOKIE, COOKIE_OPTIONS);
}

export const createInquiry = asyncHandler(async (req, res) => {
  const data = req.validated;

  // Honeypot: respond as if accepted, but persist nothing.
  if (data.honeypot && data.honeypot.trim() !== "") {
    return ok(res, { reference: generateReference() }, 201);
  }

  const accessToken = randomBytes(32).toString("base64url");
  const payload = {
    reference: generateReference(),
    submissionAccessTokenHash: hashAccessToken(accessToken),
    submissionAccessTokenExpiresAt: new Date(Date.now() + ACCESS_TTL_MS),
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

  res.cookie(ACCESS_COOKIE, accessToken, {
    ...COOKIE_OPTIONS,
    maxAge: ACCESS_TTL_MS,
  });

  // Only the public reference is returned; never the Mongo id or access token.
  return ok(res, { reference: enquiry.reference }, 201);
});

export const getCurrentInquiry = asyncHandler(async (req, res) => {
  const token = getAccessToken(req);
  if (!token || typeof token !== "string") {
    clearAccessCookie(res);
    return res.status(404).json({
      error: { code: "NOT_FOUND", message: "Enquiry not found." },
    });
  }

  const tokenHash = hashAccessToken(token);
  const enquiry = await Enquiry.findOne({
    submissionAccessTokenHash: tokenHash,
    submissionAccessTokenExpiresAt: { $gt: new Date() },
  })
    .select("reference propertyType address postalCode city livingArea")
    .lean();

  if (!enquiry) {
    clearAccessCookie(res);
    return res.status(404).json({
      error: { code: "NOT_FOUND", message: "Enquiry not found." },
    });
  }

  return ok(res, {
    inquiry: {
      reference: enquiry.reference,
      propertyType: enquiry.propertyType,
      address: enquiry.address,
      postalCode: enquiry.postalCode,
      city: enquiry.city,
      livingArea: enquiry.livingArea,
    },
  });
});

export const clearCurrentInquiry = asyncHandler(async (req, res) => {
  const token = getAccessToken(req);
  if (typeof token === "string" && token) {
    await Enquiry.updateOne(
      { submissionAccessTokenHash: hashAccessToken(token) },
      {
        $unset: {
          submissionAccessTokenHash: "",
          submissionAccessTokenExpiresAt: "",
        },
      },
    );
  }

  clearAccessCookie(res);
  return ok(res, { cleared: true });
});
