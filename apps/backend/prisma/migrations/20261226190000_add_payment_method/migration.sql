-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'transfer', 'qris');

-- AlterTable
ALTER TABLE "payment" ADD COLUMN     "method" "PaymentMethod",
ADD COLUMN     "missingPhotoReason" TEXT,
ADD COLUMN     "photoHash" TEXT,
ADD COLUMN     "photoKey" TEXT;

-- CreateIndex
CREATE INDEX "action_shopId_createdAt_idx" ON "action"("shopId", "createdAt");

-- Prisma can't express check constraints, so these are written by hand.

-- Payments from before this have no method, and nobody can say it any more. A
-- check passes when it is unknown, so nothing here may be null by itself.
ALTER TABLE "payment" ADD CONSTRAINT "payment_evidence_check" CHECK (
  CASE
    WHEN "method" IN ('transfer', 'qris')
      THEN ("photoKey" IS NULL) <> ("missingPhotoReason" IS NULL)
    ELSE "photoKey" IS NULL AND "missingPhotoReason" IS NULL
  END
);

ALTER TABLE "payment" ADD CONSTRAINT "payment_photoHash_check" CHECK (
  ("photoKey" IS NULL) = ("photoHash" IS NULL)
  AND ("photoHash" IS NULL OR "photoHash" ~ '^[0-9a-f]{64}$')
);

ALTER TABLE "payment" ADD CONSTRAINT "payment_missingPhotoReason_check" CHECK (
  "missingPhotoReason" IS NULL OR length(btrim("missingPhotoReason")) BETWEEN 1 AND 200
);
