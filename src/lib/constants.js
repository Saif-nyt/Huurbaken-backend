// Shared enums. Keep in sync with the frontend src/lib/constants.js.

export const PROPERTY_TYPES = [
  "apartment",
  "single_family",
  "multi_family",
  "residential_building",
  "mixed_use",
  "commercial",
  "portfolio",
  "other",
];

export const OCCUPANCIES = [
  "rented",
  "partially_rented",
  "vacant",
  "owner_occupied",
  "other",
];

export const CONDITIONS = [
  "as_new",
  "good",
  "needs_renovation",
  "needs_major_renovation",
  "unknown",
];

export const TIMEFRAMES = [
  "asap",
  "within_3_months",
  "within_6_months",
  "within_12_months",
  "flexible",
  "unsure",
];

export const CONTACT_METHODS = ["email", "phone", "both"];

// Canonical acquisition workflow. These exact values are persisted in MongoDB
// and used by the API, filters and dashboard. Legacy values (`viewing_scheduled`,
// `archived`, `offer`, `underreview`) were mapped once by
// `npm run migrate:statuses`; `archived` must never be written again, because the
// status field is enum-validated and would silently fail to persist.
export const STATUSES = [
  "new",
  "under_review",
  "contacted",
  "offer_prepared",
  "negotiation",
  "purchased",
  "rejected",
  "on_hold",
];

export const STATUS_LABELS = {
  new: "New",
  under_review: "Under Review",
  contacted: "Contacted",
  offer_prepared: "Offer Prepared",
  negotiation: "Negotiation",
  purchased: "Purchased",
  rejected: "Rejected",
  on_hold: "On Hold",
};

export const LANGUAGES = ["nl", "en", "de"];