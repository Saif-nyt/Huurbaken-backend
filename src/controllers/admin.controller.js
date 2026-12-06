import mongoose from "mongoose";
import { PROPERTY_TYPES, STATUSES } from "../lib/constants.js";
import { asyncHandler, fail, ok } from "../lib/http.js";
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
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toDetail(doc) {
  const { _id, __v, ...rest } = doc;
  return { id: _id.toString(), ...rest };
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
  const update = { $set: { status } };
  if (note) {
    update.$push = {
      notes: {
        text: note,
        authorEmail: req.admin?.email,
        createdAt: new Date(),
      },
    };
  }

  const doc = await Enquiry.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  }).lean();

  if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");

  return ok(res, { inquiry: toDetail(doc) });
});

export const deleteInquiry = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
  }

  if (req.query.hard === "true") {
    const doc = await Enquiry.findByIdAndDelete(req.params.id).lean();
    if (!doc) return fail(res, 404, "NOT_FOUND", "Enquiry not found.");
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