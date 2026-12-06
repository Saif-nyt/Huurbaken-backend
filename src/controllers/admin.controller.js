import mongoose from "mongoose";
import { PROPERTY_TYPES, STATUSES } from "../lib/constants.js";
import { asyncHandler, fail, ok } from "../lib/http.js";
import { storage } from "../lib/storage/index.js";
import Enquiry from "../models/Enquiry.js";

const DEFAULT_LIMIT = 20;

function toListItem(doc) {
  return {
    id: doc._id.toString(),
    reference: doc.reference,
    propertyType: doc.propertyType,
    city: doc.city,
    postalCode: doc.postalCode,
    status: doc.status,
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    imageCount: doc.images?.length ?? 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toDetail(doc) {
  const { _id, __v, images, ...rest } = doc;
  return {
    id: _id.toString(),
    ...rest,
    // The storage key is deliberately never exposed to the client; admins must
    // fetch bytes through the authenticated image endpoint using the image id.
    images: (images ?? []).map((image) => ({
      id: image._id?.toString() ?? image._id,
      provider: image.provider,
      format: image.format,
      size: image.size,
      originalName: image.originalName,
      width: image.width,
      height: image.height,
    })),
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const getStats = asyncHandler(async (_req, res) => {
  const [byStatus, total, recent] = await Promise.all([
    Enquiry.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Enquiry.countDocuments(),
    Enquiry.find().sort({ createdAt: -1 }).limit(6).lean(),
  ]);

  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  for (const row of byStatus) {
    if (row._id in counts) counts[row._id] = row.count;
  }

  return ok(res, { total, byStatus: counts, recent: recent.map(toListItem) });
});

export const listInquiries = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(req.query.limit, 10) || DEFAULT_LIMIT),
  );
  const { status, propertyType, q, sort } = req.query;

  const filter = {};
  if (STATUSES.includes(status)) filter.status = status;
  if (PROPERTY_TYPES.includes(propertyType)) filter.propertyType = propertyType;

  if (typeof q === "string" && q.trim()) {
    const pattern = new RegExp(escapeRegex(q.trim()), "i");
    filter.$or = [
      { reference: pattern },
      { firstName: pattern },
      { lastName: pattern },
      { email: pattern },
      { city: pattern },
      { address: pattern },
    ];
  }

  const sortOrder = sort === "oldest" ? 1 : -1;

  const [items, total] = await Promise.all([
    Enquiry.find(filter)
      .sort({ createdAt: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Enquiry.countDocuments(filter),
  ]);

  return ok(res, {
    items: items.map(toListItem),
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  });
});

const CSV_COLUMNS = [
  ["Reference", "reference"],
  ["Status", "status"],
  ["Property type", "propertyType"],
  ["Address", "address"],
  ["Postal code", "postalCode"],
  ["City", "city"],
  ["Federal state", "federalState"],
  ["Country", "country"],
  ["Units", "units"],
  ["Living area", "livingArea"],
  ["Plot area", "plotArea"],
  ["Year built", "constructionYear"],
  ["Occupancy", "occupancy"],
  ["Condition", "condition"],
  ["Tenant information", "tenantInfo"],
  ["Timeframe", "timeframe"],
  ["Price expectation", "priceExpectation"],
  ["Message", "message"],
  ["First name", "firstName"],
  ["Last name", "lastName"],
  ["Email", "email"],
  ["Phone", "phone"],
  ["Contact method", "contactMethod"],
  ["Language", "language"],
  ["Photographs", "images"],
  ["Submitted", "createdAt"],
  ["Last updated", "updatedAt"],
];

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === "object"
        ? JSON.stringify(value)
        : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

// Streams a UTF-8 CSV of every enquiry (respecting the same filters as the
// list view). BOM keeps Excel happy with German umlauts.
export const exportInquiries = asyncHandler(async (req, res) => {
  const { status, propertyType, q } = req.query;
  const filter = {};
  if (STATUSES.includes(status)) filter.status = status;
  if (PROPERTY_TYPES.includes(propertyType)) filter.propertyType = propertyType;
  if (typeof q === "string" && q.trim()) {
    const pattern = new RegExp(escapeRegex(q.trim()), "i");
    filter.$or = [
      { reference: pattern },
      { firstName: pattern },
      { lastName: pattern },
      { email: pattern },
      { city: pattern },
      { address: pattern },
    ];
  }

  const docs = await Enquiry.find(filter).sort({ createdAt: -1 }).lean();

  const lines = [CSV_COLUMNS.map(([label]) => csvCell(label)).join(",")];
  for (const doc of docs) {
    lines.push(
      CSV_COLUMNS.map(([, key]) => {
        if (key === "images") return csvCell(doc.images?.length ?? 0);
        return csvCell(doc[key]);
      }).join(","),
    );
  }

  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="huurbaken-enquiries-${stamp}.csv"`,
  );
  res.send(`\uFEFF${lines.join("\r\n")}`);
});

export const getInquiry = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  const doc = await Enquiry.findById(req.params.id).lean();
  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  return ok(res, { inquiry: toDetail(doc) });
});

export const updateInquiry = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  const data = req.validated;
  const set = {};
  for (const key of ["firstName", "lastName", "email", "phone", "status"]) {
    if (data[key] !== undefined) set[key] = data[key];
  }

  const update = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (data.note) {
    update.$push = {
      notes: {
        text: data.note,
        kind: "note",
        authorEmail: req.admin?.email,
        createdAt: new Date(),
      },
    };
  }

  if (Object.keys(update).length === 0) {
    return fail(res, 422, "NO_CHANGES", "No permitted fields were provided.");
  }

  const doc = await Enquiry.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  }).lean();

  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  return ok(res, { inquiry: toDetail(doc) });
});

export const updateStatus = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  const { status, note } = req.validated;
  const doc = await Enquiry.findById(req.params.id);
  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  const previous = doc.status;
  doc.status = status;

  if (previous !== status) {
    doc.notes.push({
      text: `Status changed: ${previous} → ${status}`,
      kind: "status",
      authorEmail: req.admin?.email,
      createdAt: new Date(),
    });
  }

  if (note) {
    doc.notes.push({
      text: note,
      kind: "note",
      authorEmail: req.admin?.email,
      createdAt: new Date(),
    });
  }

  await doc.save();

  return ok(res, { inquiry: toDetail(doc.toObject()) });
});

export const deleteInquiry = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  if (req.query.hard === "true") {
    const doc = await Enquiry.findById(req.params.id).lean();
    if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

    await Enquiry.findByIdAndDelete(req.params.id);

    // Best-effort removal of the private files; a storage hiccup must not fail
    // the admin request.
    const images = Array.isArray(doc.images) ? doc.images : [];
    const results = await Promise.allSettled(
      images.map((image) => storage.remove(image.key)),
    );
    results.forEach((result, index) => {
      if (result.status === "rejected") {
        console.error(
          "[storage] failed to delete image",
          images[index]?.key,
          result.reason?.message ?? result.reason,
        );
      }
    });

    return ok(res, { id: req.params.id, deleted: true });
  }

  const doc = await Enquiry.findByIdAndUpdate(
    req.params.id,
    { $set: { status: "archived" } },
    { new: true },
  ).lean();

  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  return ok(res, { id: req.params.id, archived: true });
});

export const getInquiryImage = asyncHandler(async (req, res) => {
  const { id, imageId } = req.params;

  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(imageId)) {
    return fail(res, 404, "NOT_FOUND", "Image not found.");
  }

  const doc = await Enquiry.findById(id).lean();
  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  const image = (doc.images ?? []).find(
    (item) => item._id && item._id.toString() === imageId,
  );
  if (!image) return fail(res, 404, "NOT_FOUND", "Image not found.");

  // Remote driver: hand the admin a short-lived signed URL (never a public one).
  if (storage.driver === "cloudinary" && typeof storage.signedUrl === "function") {
    const url = storage.signedUrl(image.key, {
      expiresInSeconds: 60,
      format: image.format,
    });
    return res.redirect(302, url);
  }

  let opened;
  try {
    opened = await storage.open(image.key, image);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return fail(res, 404, "NOT_FOUND", "Image not found.");
    }
    throw error;
  }

  res.setHeader("Content-Type", opened.contentType);
  res.setHeader("Cache-Control", "private, no-store");

  opened.stream.on("error", (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    fail(res, 500, "SERVER_ERROR", "The image could not be read.");
  });

  opened.stream.pipe(res);
});