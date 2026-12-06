/**
 * One-off, idempotent status vocabulary migration.
 *
 * Legacy values are mapped onto the canonical eight-state acquisition
 * workflow. The original value is preserved in a status-history entry; no
 * enquiry is deleted and running this script again is a no-op.
 *
 * Usage: npm run migrate:statuses
 */
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { STATUSES } from "../src/lib/constants.js";
import Enquiry from "../src/models/Enquiry.js";

const MAPPINGS = {
  viewing_scheduled: "contacted",
  archived: "on_hold",
  offer: "offer_prepared",
  underreview: "under_review",
};

async function main() {
  await connectDatabase();

  const legacy = await Enquiry.find({ status: { $nin: STATUSES } }).lean();
  let migrated = 0;
  let unmapped = 0;

  for (const doc of legacy) {
    const nextStatus = MAPPINGS[String(doc.status).trim().toLowerCase()];
    if (!nextStatus) {
      unmapped += 1;
      continue;
    }

    await Enquiry.updateOne(
      { _id: doc._id, status: doc.status },
      {
        $set: { status: nextStatus },
        $push: {
          statusHistory: {
            previousStatus: String(doc.status),
            newStatus: nextStatus,
            changedBy: "system:status-migration",
            note: "Mapped legacy status to the standardized acquisition workflow.",
            createdAt: new Date(),
          },
        },
      },
    );
    migrated += 1;
  }

  console.log(
    `Status migration complete: ${migrated} migrated, ${unmapped} unrecognized record(s) left untouched.`,
  );
}

main()
  .catch((error) => {
    console.error("Status migration failed:", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase().catch(() => {});
  });
