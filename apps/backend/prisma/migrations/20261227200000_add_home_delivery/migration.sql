-- CreateEnum
CREATE TYPE "CustomerCheck" AS ENUM ('phone_call', 'ticket_shown');

-- CreateEnum
CREATE TYPE "TripResult" AS ENUM ('delivered', 'brought_back');

-- AlterEnum
ALTER TYPE "MessageKind" ADD VALUE 'on_the_way';

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "deliverAt" TIMESTAMPTZ(3),
ADD COLUMN     "deliveryAddress" TEXT,
ADD COLUMN     "deliveryFeeId" UUID,
ADD COLUMN     "deliveryNote" TEXT,
ADD COLUMN     "outAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "delivery_settings" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "offersDelivery" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "membershipId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "actionId" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,

    CONSTRAINT "delivery_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_fee" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "settingsId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "amountIdr" INTEGER NOT NULL,

    CONSTRAINT "delivery_fee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_change" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "deliverAtBefore" TIMESTAMPTZ(3),
    "deliverAtAfter" TIMESTAMPTZ(3),
    "addressBefore" TEXT,
    "addressAfter" TEXT,
    "noteBefore" TEXT,
    "noteAfter" TEXT,
    "feeIdBefore" UUID,
    "feeIdAfter" UUID,
    "totalIdrBefore" INTEGER NOT NULL,
    "totalIdrAfter" INTEGER NOT NULL,
    "checkedBy" "CustomerCheck",
    "addedPhone" TEXT,

    CONSTRAINT "delivery_change_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateTable
CREATE TABLE "delivery_trip" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "courierName" TEXT NOT NULL,
    "courierId" UUID,
    "resultActionId" UUID,
    "result" "TripResult",
    "receivedBy" TEXT,
    "returnReason" TEXT,

    CONSTRAINT "delivery_trip_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_settings_shopId_version_key" ON "delivery_settings"("shopId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_settings_shopId_actionId_key" ON "delivery_settings"("shopId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_settings_providerId_shopId_id_key" ON "delivery_settings"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_fee_settingsId_position_key" ON "delivery_fee"("settingsId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_fee_providerId_shopId_id_key" ON "delivery_fee"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_change_providerId_shopId_ticketId_actionId_key" ON "delivery_change"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_change_ticketId_revision_key" ON "delivery_change"("ticketId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_trip_providerId_shopId_ticketId_actionId_key" ON "delivery_trip"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_trip_providerId_shopId_ticketId_resultActionId_key" ON "delivery_trip"("providerId", "shopId", "ticketId", "resultActionId");

-- CreateIndex
CREATE INDEX "ticket_shopId_collectedAt_deliverAt_id_idx" ON "ticket"("shopId", "collectedAt", "deliverAt", "id");

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_providerId_shopId_deliveryFeeId_fkey" FOREIGN KEY ("providerId", "shopId", "deliveryFeeId") REFERENCES "delivery_fee"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_fee" ADD CONSTRAINT "delivery_fee_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_fee" ADD CONSTRAINT "delivery_fee_providerId_shopId_settingsId_fkey" FOREIGN KEY ("providerId", "shopId", "settingsId") REFERENCES "delivery_settings"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_providerId_shopId_feeIdBefore_fkey" FOREIGN KEY ("providerId", "shopId", "feeIdBefore") REFERENCES "delivery_fee"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_providerId_shopId_feeIdAfter_fkey" FOREIGN KEY ("providerId", "shopId", "feeIdAfter") REFERENCES "delivery_fee"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_providerId_shopId_courierId_fkey" FOREIGN KEY ("providerId", "shopId", "courierId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_providerId_shopId_ticketId_resultActionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "resultActionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;



-- Prisma can't express check constraints or partial indexes, so these are
-- written by hand.

ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_version_check" CHECK ("version" > 0);

ALTER TABLE "delivery_fee" ADD CONSTRAINT "delivery_fee_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);

ALTER TABLE "delivery_fee" ADD CONSTRAINT "delivery_fee_amountIdr_check" CHECK ("amountIdr" >= 0);

-- A delivery has a time, an address and a fee. A paid order keeps its fee when
-- the customer collects it after all.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_delivery_check" CHECK (
  num_nulls("deliverAt", "deliveryAddress") IN (0, 2)
  AND ("deliverAt" IS NULL OR "deliveryFeeId" IS NOT NULL)
  AND ("deliverAt" IS NOT NULL OR "deliveryNote" IS NULL)
);

ALTER TABLE "ticket" ADD CONSTRAINT "ticket_deliveryAddress_check" CHECK (char_length(btrim("deliveryAddress")) BETWEEN 1 AND 300);

-- Nothing is on the road unless it was ready for its delivery, and nothing that
-- is on the road has ended.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_outAt_check" CHECK (
  "outAt" IS NULL
  OR ("deliverAt" IS NOT NULL AND "readyAt" IS NOT NULL AND "collectedAt" IS NULL AND "cancelledAt" IS NULL)
);

ALTER TABLE "delivery_change" ADD CONSTRAINT "delivery_change_checkedBy_check" CHECK ("addedPhone" IS NULL OR "checkedBy" IS NOT DISTINCT FROM 'ticket_shown');

ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_courierName_check" CHECK (char_length(btrim("courierName")) > 0);

ALTER TABLE "delivery_trip" ADD CONSTRAINT "delivery_trip_result_check" CHECK (
  num_nulls("resultActionId", "result") IN (0, 2)
  AND ("receivedBy" IS NULL OR "result" IS NOT DISTINCT FROM 'delivered')
  AND ("result" IS NOT DISTINCT FROM 'brought_back') = ("returnReason" IS NOT NULL)
);

-- A ticket is on one trip at a time.
CREATE UNIQUE INDEX "delivery_trip_open_key" ON "delivery_trip"("ticketId") WHERE "result" IS NULL;
