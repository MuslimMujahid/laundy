-- DropIndex
DROP INDEX "ticket_shopId_readyAt_id_idx";

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "collectedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "collection" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,

    CONSTRAINT "collection_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "collection_providerId_shopId_ticketId_key" ON "collection"("providerId", "shopId", "ticketId");

-- CreateIndex
CREATE UNIQUE INDEX "collection_providerId_shopId_ticketId_actionId_key" ON "collection"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE INDEX "ticket_shopId_collectedAt_readyAt_id_idx" ON "ticket"("shopId", "collectedAt", "readyAt", "id");

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_payment_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "payment"("providerId", "shopId", "ticketId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "collection" ADD CONSTRAINT "collection_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express check constraints, so this is written by hand.
-- Reopening a service clears readyAt, so this also stops work on a collected ticket.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_collectedAt_check" CHECK ("collectedAt" IS NULL OR "readyAt" IS NOT NULL);
