-- CreateEnum
CREATE TYPE "TicketCheckResult" AS ENUM ('as_recorded', 'paid', 'handed_over');

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "recoveryId" UUID;

-- CreateTable
CREATE TABLE "recovery" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "recordsUntil" TIMESTAMPTZ(3) NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "recovery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_check" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "recoveryId" UUID NOT NULL,
    "result" "TicketCheckResult" NOT NULL,

    CONSTRAINT "ticket_check_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "recovery_providerId_shopId_id_key" ON "recovery"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_check_ticketId_recoveryId_key" ON "ticket_check"("ticketId", "recoveryId");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_check_providerId_shopId_ticketId_actionId_key" ON "ticket_check"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE INDEX "ticket_shopId_recoveryId_idx" ON "ticket"("shopId", "recoveryId");

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_providerId_shopId_recoveryId_fkey" FOREIGN KEY ("providerId", "shopId", "recoveryId") REFERENCES "recovery"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery" ADD CONSTRAINT "recovery_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_check" ADD CONSTRAINT "ticket_check_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_check" ADD CONSTRAINT "ticket_check_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_check" ADD CONSTRAINT "ticket_check_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_check" ADD CONSTRAINT "ticket_check_providerId_shopId_recoveryId_fkey" FOREIGN KEY ("providerId", "shopId", "recoveryId") REFERENCES "recovery"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "recovery" ADD CONSTRAINT "recovery_period_check" CHECK ("startedAt" > "recordsUntil");

-- Nothing has to be found out about a ticket that ended before the backup.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_recoveryId_check" CHECK ("recoveryId" IS NULL OR ("collectedAt" IS NULL AND "cancelledAt" IS NULL));

-- An owner and their session, or neither for a recovery.
ALTER TABLE "shop_computer" DROP CONSTRAINT "shop_computer_removal_check";
ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_removal_check" CHECK (
  num_nulls("removedById", "removedSessionId") IN (0, 2)
  AND ("removedAt" IS NOT NULL OR "removedById" IS NULL)
);
