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

export const STATUSES = [
  "new",
  "under_review",
  "contacted",
  "viewing_scheduled",
  "offer_prepared",
  "negotiation",
  "purchased",
  "rejected",
  "archived",
];

export const LANGUAGES = ["de", "en"];