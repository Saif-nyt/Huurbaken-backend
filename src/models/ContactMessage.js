import mongoose from "mongoose";
import { LANGUAGES } from "../lib/constants.js";

const contactMessageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 200,
    },
    subject: { type: String, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    language: { type: String, enum: LANGUAGES, default: "nl" },
  },
  { timestamps: true },
);

contactMessageSchema.index({ createdAt: -1 });

export default
  mongoose.models.ContactMessage ||
  mongoose.model("ContactMessage", contactMessageSchema);