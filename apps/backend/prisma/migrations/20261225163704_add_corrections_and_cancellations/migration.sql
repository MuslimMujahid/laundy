-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "cancelledAt" TIMESTAMPTZ(3),
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "correction" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "customerNameBefore" TEXT NOT NULL,
    "customerNameAfter" TEXT NOT NULL,
    "customerPhoneBefore" TEXT,
    "customerPhoneAfter" TEXT,
    "promisedAtBefore" TIMESTAMPTZ(3) NOT NULL,
    "promisedAtAfter" TIMESTAMPTZ(3) NOT NULL,
    "totalIdrBefore" INTEGER NOT NULL,
    "totalIdrAfter" INTEGER NOT NULL,

    CONSTRAINT "correction_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateTable
CREATE TABLE "line_correction" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "lineId" UUID NOT NULL,
    "quantityBefore" INTEGER NOT NULL,
    "quantityAfter" INTEGER NOT NULL,
    "amountIdrBefore" INTEGER NOT NULL,
    "amountIdrAfter" INTEGER NOT NULL,

    CONSTRAINT "line_correction_pkey" PRIMARY KEY ("shopId","actionId","lineId")
);

-- CreateTable
CREATE TABLE "cancellation" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "cancellation_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "correction_providerId_shopId_ticketId_actionId_key" ON "correction"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "correction_ticketId_revision_key" ON "correction"("ticketId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "cancellation_providerId_shopId_ticketId_key" ON "cancellation"("providerId", "shopId", "ticketId");

-- CreateIndex
CREATE UNIQUE INDEX "cancellation_providerId_shopId_ticketId_actionId_key" ON "cancellation"("providerId", "shopId", "ticketId", "actionId");

-- AddForeignKey
ALTER TABLE "correction" ADD CONSTRAINT "correction_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction" ADD CONSTRAINT "correction_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction" ADD CONSTRAINT "correction_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_correction" ADD CONSTRAINT "line_correction_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_correction" ADD CONSTRAINT "line_correction_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "correction"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_correction" ADD CONSTRAINT "line_correction_providerId_shopId_ticketId_lineId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "lineId") REFERENCES "ticket_line"("providerId", "shopId", "ticketId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cancellation" ADD CONSTRAINT "cancellation_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express check constraints, so these are written by hand.

-- A cancelled ticket is never handed over.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_cancelled_collected_check" CHECK ("cancelledAt" IS NULL OR "collectedAt" IS NULL);

ALTER TABLE "ticket" ADD CONSTRAINT "ticket_revision_check" CHECK ("revision" >= 1);

-- The first correction takes a ticket from revision 1 to 2.
ALTER TABLE "correction" ADD CONSTRAINT "correction_revision_check" CHECK ("revision" >= 2);

ALTER TABLE "line_correction" ADD CONSTRAINT "line_correction_quantity_check" CHECK ("quantityAfter" > 0 AND "quantityAfter" <> "quantityBefore");
