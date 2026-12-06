import mongoose from "mongoose";
import { Readable } from "node:stream";
import { PROPERTY_TYPES, STATUSES } from "../lib/constants.js";
import { asyncHandler, fail, ok } from "../lib/http.js";
import { getStorageDriver, storage } from "../lib/storage/index.js";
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

function parseDay(value, endOfDay) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(
    `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`,
  );
  if (Number.isNaN(date.getTime())) return null;
  // Reject impossible calendar dates such as 2026-02-31.
  if (date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

const SUBMISSION_RANGES = {
  last_7_days: 7,
  last_30_days: 30,
  last_90_days: 90,
};

/** Start of a preset submission window, or null when the value is unknown. */
function presetStart(value, now) {
  if (value === "this_year") {
    return new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  }
  const days = SUBMISSION_RANGES[value];
  if (!days) return null;
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}

// Builds the shared list/export filter and returns a browsable error instead of
// silently ignoring malformed filters.
function buildInquiryFilter(query) {
  const filter = {};

  if (query.status !== undefined && query.status !== "") {
    if (!STATUSES.includes(query.status)) {
      return { error: "Unknown enquiry status filter." };
    }
    filter.status = query.status;
  }

  if (query.propertyType !== undefined && query.propertyType !== "") {
    if (!PROPERTY_TYPES.includes(query.propertyType)) {
      return { error: "Unknown property type filter." };
    }
    filter.propertyType = query.propertyType;
  }

  if (query.q !== undefined) {
    if (typeof query.q !== "string" || query.q.length > 200) {
      return { error: "Search query is too long." };
    }
    if (query.q.trim()) {
      const pattern = new RegExp(escapeRegex(query.q.trim()), "i");
      filter.$or = [
        { reference: pattern },
        { firstName: pattern },
        { lastName: pattern },
        { email: pattern },
        { city: pattern },
        { address: pattern },
      ];
    }
  }

  const hasFrom = query.dateFrom !== undefined && query.dateFrom !== "";
  const hasTo = query.dateTo !== undefined && query.dateTo !== "";
  const dateFrom = hasFrom ? parseDay(query.dateFrom, false) : null;
  const dateTo = hasTo ? parseDay(query.dateTo, true) : null;

  if (hasFrom && !dateFrom) {
    return { error: "Invalid from date. Use YYYY-MM-DD." };
  }
  if (hasTo && !dateTo) {
    return { error: "Invalid to date. Use YYYY-MM-DD." };
  }
  if (dateFrom && dateTo && dateFrom > dateTo) {
    return { error: "The from date must be on or before the to date." };
  }

  // Convenience preset that the list UI shows as a single "Submitted" choice.
  const hasPreset = query.submitted !== undefined && query.submitted !== "";
  const presetFrom = hasPreset
    ? presetStart(query.submitted, new Date())
    : null;
  if (hasPreset && !presetFrom) {
    return { error: "Unknown submission date filter." };
  }

  const lowerBound = [dateFrom, presetFrom]
    .filter(Boolean)
    .sort((a, b) => b - a)[0];

  if (lowerBound || dateTo) {
    filter.createdAt = {};
    if (lowerBound) filter.createdAt.$gte = lowerBound;
    if (dateTo) filter.createdAt.$lte = dateTo;
  }

  return { filter };
}

// Better Auth exposes the user id as `id`; the fallback keeps old sessions
// usable without ever trusting a client-provided actor.
function adminActor(admin) {
  return {
    id: String(admin?.id ?? admin?._id ?? admin?.email ?? "admin"),
    email: admin?.email,
  };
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
  const { sort } = req.query;
  const built = buildInquiryFilter(req.query);
  if (built.error) {
    return fail(res, 400, "INVALID_FILTER", built.error);
  }
  const filter = built.filter;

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
  const built = buildInquiryFilter(req.query);
  if (built.error) {
    return fail(res, 400, "INVALID_FILTER", built.error);
  }

  const docs = await Enquiry.find(built.filter).sort({ createdAt: -1 }).lean();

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
  const actor = adminActor(req.admin);
  const set = {};
  for (const key of ["firstName", "lastName", "email", "phone"]) {
    if (data[key] !== undefined) set[key] = data[key];
  }

  const update = {};
  if (Object.keys(set).length > 0) update.$set = set;
  if (data.note) {
    update.$push = {
      notes: {
        text: data.note,
        kind: "note",
        authorId: actor.id,
        authorEmail: actor.email,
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
  const actor = adminActor(req.admin);

  // Compare-and-set on the previous status, retrying once on a concurrent
  // change. Status + history + audit metadata are written in one atomic
  // MongoDB update, so a failed write can never leave half a transition.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const current = await Enquiry.findOne({ _id: req.params.id, status: { $ne: status } }).lean();
    if (!current) {
      const exists = await Enquiry.findById(req.params.id).lean();
      if (!exists) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
      return fail(
        res,
        422,
        "STATUS_UNCHANGED",
        "The enquiry already has this status.",
      );
    }

    const changedAt = new Date();
    const updated = await Enquiry.findOneAndUpdate(
      { _id: current._id, status: current.status },
      {
        $set: { status, updatedAt: changedAt },
        $push: {
          statusHistory: {
            previousStatus: current.status,
            newStatus: status,
            changedBy: actor.id,
            changedByEmail: actor.email,
            ...(note ? { note } : {}),
            createdAt: changedAt,
          },
        },
      },
      { new: true, runValidators: true },
    ).lean();

    if (updated) {
      return ok(res, { inquiry: toDetail(updated) });
    }
  }

  return fail(
    res,
    409,
    "CONFLICT",
    "The enquiry changed while saving. Reload and try again.",
  );
});

export const addNote = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  const actor = adminActor(req.admin);
  const doc = await Enquiry.findOneAndUpdate(
    { _id: req.params.id },
    {
      $push: {
        notes: {
          text: req.validated.text,
          kind: "note",
          authorId: actor.id,
          authorEmail: actor.email,
          createdAt: new Date(),
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  return ok(res, { inquiry: toDetail(doc) }, 201);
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
      images.map(async (image) => {
        const imageStorage = image.provider
          ? getStorageDriver(image.provider)
          : storage;
        if (!imageStorage) {
          throw new Error(`Unknown image storage provider "${image.provider}".`);
        }
        await imageStorage.remove(image.key);
      }),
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

  // Soft delete is retired together with the `archived` status: it is outside
  // the canonical workflow, so writing it would be rejected by the model enum.
  // Callers must choose an explicit workflow status (On Hold) or a hard delete.
  return fail(
    res,
    400,
    "INVALID_DELETE_MODE",
    "Soft delete is no longer supported. Set a status instead, or delete permanently with ?hard=true.",
  );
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
  const imageStorage = image.provider
    ? getStorageDriver(image.provider)
    : storage;
  if (!imageStorage) {
    console.error("[storage] unknown image provider", image.provider);
    return fail(res, 502, "IMAGE_UNAVAILABLE", "The image could not be read.");
  }

  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  // Proxy private assets so the browser only needs to authenticate against the
  // API origin; remote storage never receives a public browser request.
  if (
    imageStorage.name === "cloudinary" &&
    typeof imageStorage.signedUrl === "function"
  ) {
    const url = imageStorage.signedUrl(image.key, {
      expiresInSeconds: 60,
      format: image.format,
    });
    let remote;
    try {
      remote = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    } catch (error) {
      console.error("[storage] private image fetch failed", error.name);
      return fail(res, 502, "IMAGE_UNAVAILABLE", "The image could not be read.");
    }

    if (!remote.ok || !remote.body) {
      console.error(
        "[storage] private image fetch failed",
        `upstream status ${remote.status}`,
      );
      return fail(
        res,
        remote.status === 404 ? 404 : 502,
        remote.status === 404 ? "NOT_FOUND" : "IMAGE_UNAVAILABLE",
        remote.status === 404 ? "Image not found." : "The image could not be read.",
      );
    }

    const contentType = remote.headers.get("content-type")?.split(";")[0];
    if (!contentType?.startsWith("image/")) {
      console.error("[storage] private image fetch returned a non-image response");
      return fail(res, 502, "IMAGE_UNAVAILABLE", "The image could not be read.");
    }

    res.setHeader("Content-Type", contentType);
    const contentLength = remote.headers.get("content-length");
    if (contentLength && /^\d+$/.test(contentLength)) {
      res.setHeader("Content-Length", contentLength);
    }

    const stream = Readable.fromWeb(remote.body);
    stream.on("error", (error) => {
      if (res.headersSent) {
        res.destroy(error);
        return;
      }
      fail(res, 502, "IMAGE_UNAVAILABLE", "The image could not be read.");
    });
    return stream.pipe(res);
  }

  let opened;
  try {
    opened = await imageStorage.open(image.key, image);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return fail(res, 404, "NOT_FOUND", "Image not found.");
    }
    throw error;
  }

  res.setHeader("Content-Type", opened.contentType);

  opened.stream.on("error", (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    fail(res, 500, "SERVER_ERROR", "The image could not be read.");
  });

  opened.stream.pipe(res);
});