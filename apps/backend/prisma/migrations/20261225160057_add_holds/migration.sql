-- CreateEnum
CREATE TYPE "HoldKind" AS ENUM ('lost_ticket', 'dispute');

-- CreateEnum
CREATE TYPE "HoldProof" AS ENUM ('ticket_copy', 'phone_check');

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "openHoldCount" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "hold" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "kind" "HoldKind" NOT NULL,
    "reason" TEXT NOT NULL,
    "resolvedActionId" UUID,
    "note" TEXT,
    "proof" "HoldProof",

    CONSTRAINT "hold_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "hold_providerId_shopId_ticketId_actionId_key" ON "hold"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "hold_providerId_shopId_ticketId_resolvedActionId_key" ON "hold"("providerId", "shopId", "ticketId", "resolvedActionId");

-- AddForeignKey
ALTER TABLE "hold" ADD CONSTRAINT "hold_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hold" ADD CONSTRAINT "hold_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hold" ADD CONSTRAINT "hold_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hold" ADD CONSTRAINT "hold_providerId_shopId_ticketId_resolvedActionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "resolvedActionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express partial indexes and check constraints, so these are
-- written by hand.

-- One open hold of each kind per ticket.
CREATE UNIQUE INDEX "hold_open_key" ON "hold"("providerId", "shopId", "ticketId", "kind") WHERE "resolvedActionId" IS NULL;

-- A hold is settled all at once, with proof exactly for a lost ticket.
ALTER TABLE "hold" ADD CONSTRAINT "hold_resolution_check" CHECK (
  CASE
    WHEN "resolvedActionId" IS NULL THEN "note" IS NULL AND "proof" IS NULL
    ELSE "note" IS NOT NULL AND ("proof" IS NOT NULL) = ("kind" = 'lost_ticket')
  END
);

ALTER TABLE "ticket" ADD CONSTRAINT "ticket_openHoldCount_check" CHECK ("openHoldCount" >= 0);

-- A ticket on hold is never handed over.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_collected_hold_check" CHECK ("collectedAt" IS NULL OR "openHoldCount" = 0);
