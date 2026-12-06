import mongoose from "mongoose";
import {
  CONDITIONS,
  CONTACT_METHODS,
  LANGUAGES,
  OCCUPANCIES,
  PROPERTY_TYPES,
  STATUSES,
  TIMEFRAMES,
} from "../lib/constants.js";

// Internal notes are visible only through authenticated admin endpoints. The
// legacy `kind: "status"` entries remain readable but new transitions are
// recorded in `statusHistory` below.
const noteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    kind: {
      type: String,
      enum: ["note", "status"],
      default: "note",
    },
    authorId: { type: String, trim: true, maxlength: 200 },
    authorEmail: { type: String, trim: true, maxlength: 200 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

// Immutable audit trail for every status transition. `previousStatus` is a
// string because a one-off legacy migration records the old vocabulary too.
const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, required: true, trim: true, maxlength: 40 },
    newStatus: { type: String, required: true, enum: STATUSES },
    changedBy: { type: String, required: true, trim: true, maxlength: 200 },
    changedByEmail: { type: String, trim: true, maxlength: 200 },
    note: { type: String, trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

// Storage reference + metadata for an uploaded enquiry image. Binary data is
// never stored in MongoDB; only the private storage key is kept server-side.
const imageSchema = new mongoose.Schema(
  {
    provider: { type: String, required: true },
    key: { type: String, required: true },
    format: { type: String, required: true },
    size: { type: Number, required: true },
    originalName: { type: String, trim: true, maxlength: 260 },
    width: { type: Number },
    height: { type: Number },
  },
  { _id: true },
);

const enquirySchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    propertyType: {
      type: String,
      required: true,
      enum: PROPERTY_TYPES,
      index: true,
    },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    postalCode: { type: String, required: true, trim: true, maxlength: 10 },
    city: { type: String, required: true, trim: true, maxlength: 120, index: true },
    federalState: { type: String, trim: true, maxlength: 120 },
    country: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      default: "Deutschland",
    },

    units: { type: Number, min: 0, max: 2000 },
    livingArea: { type: Number, min: 0 },
    plotArea: { type: Number, min: 0 },
    constructionYear: { type: Number, min: 1500, max: 2100 },
    occupancy: { type: String, required: true, enum: OCCUPANCIES },
    condition: { type: String, required: true, enum: CONDITIONS },
    tenantInfo: { type: String, trim: true, maxlength: 1000 },
    timeframe: { type: String, enum: TIMEFRAMES },
    priceExpectation: { type: Number, min: 0 },
    message: { type: String, trim: true, maxlength: 2000 },

    firstName: { type: String, required: true, trim: true, maxlength: 80, index: true },
    lastName: { type: String, required: true, trim: true, maxlength: 80, index: true },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 200,
      index: true,
    },
    phone: { type: String, required: true, trim: true, maxlength: 40 },
    contactMethod: { type: String, enum: CONTACT_METHODS },
    privacyAccepted: { type: Boolean, required: true },

    language: { type: String, required: true, enum: LANGUAGES, default: "de" },
    status: {
      type: String,
      required: true,
      enum: STATUSES,
      default: "new",
      index: true,
    },
    notes: { type: [noteSchema], default: [] },
    statusHistory: { type: [statusHistorySchema], default: [] },
    images: { type: [imageSchema], default: [] },
  },
  { timestamps: true },
);

// Common admin list/filter access patterns.
enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ status: 1, createdAt: -1 });

enquirySchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, result) => {
    delete result.__v;
    return result;
  },
});

export default mongoose.models.Enquiry || mongoose.model("Enquiry", enquirySchema);