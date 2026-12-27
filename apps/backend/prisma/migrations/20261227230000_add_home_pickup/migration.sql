-- CreateEnum
CREATE TYPE "PickupState" AS ENUM ('requested', 'at_shop', 'ordered', 'cancelled');

-- CreateEnum
CREATE TYPE "PickupChangeKind" AS ENUM ('requested', 'changed', 'arrived', 'cancelled');

-- AlterTable
ALTER TABLE "shop" ADD COLUMN     "nextPickupNumber" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "pickupId" UUID;

-- AlterTable
ALTER TABLE "delivery_settings" ADD COLUMN     "offersPickup" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "pickup" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "state" "PickupState" NOT NULL DEFAULT 'requested',
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "note" TEXT,
    "pickupAt" TIMESTAMPTZ(3) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "endedAt" TIMESTAMPTZ(3),

    CONSTRAINT "pickup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pickup_change" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "pickupId" UUID NOT NULL,
    "kind" "PickupChangeKind" NOT NULL,
    "revision" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "address" TEXT,
    "note" TEXT,
    "pickupAt" TIMESTAMPTZ(3),
    "reason" TEXT,
    "membershipId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pickup_change_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE INDEX "pickup_shopId_endedAt_pickupAt_idx" ON "pickup"("shopId", "endedAt", "pickupAt");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_shopId_number_key" ON "pickup"("shopId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_providerId_shopId_id_key" ON "pickup"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "pickup_change_pickupId_revision_key" ON "pickup_change"("pickupId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_providerId_shopId_pickupId_key" ON "ticket"("providerId", "shopId", "pickupId");

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_providerId_shopId_pickupId_fkey" FOREIGN KEY ("providerId", "shopId", "pickupId") REFERENCES "pickup"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup" ADD CONSTRAINT "pickup_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_change" ADD CONSTRAINT "pickup_change_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_change" ADD CONSTRAINT "pickup_change_providerId_shopId_pickupId_fkey" FOREIGN KEY ("providerId", "shopId", "pickupId") REFERENCES "pickup"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pickup_change" ADD CONSTRAINT "pickup_change_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Prisma can't express check constraints, so these are written by hand.

ALTER TABLE "pickup" ADD CONSTRAINT "pickup_number_check" CHECK ("number" > 0);

ALTER TABLE "pickup" ADD CONSTRAINT "pickup_values_check" CHECK (
  char_length(btrim("customerName")) > 0
  AND char_length(btrim("customerPhone")) > 0
  AND char_length(btrim("address")) BETWEEN 1 AND 300
);

ALTER TABLE "pickup" ADD CONSTRAINT "pickup_endedAt_check" CHECK (("endedAt" IS NOT NULL) = ("state" IN ('ordered', 'cancelled')));

-- A request and a change to one give every value. Only a cancellation has a
-- reason.
ALTER TABLE "pickup_change" ADD CONSTRAINT "pickup_change_values_check" CHECK (
  num_nulls("customerName", "customerPhone", "address", "pickupAt") = CASE WHEN "kind" IN ('requested', 'changed') THEN 0 ELSE 4 END
  AND ("note" IS NULL OR "kind" IN ('requested', 'changed'))
);

ALTER TABLE "pickup_change" ADD CONSTRAINT "pickup_change_reason_check" CHECK (("reason" IS NOT NULL) = ("kind" = 'cancelled'));
