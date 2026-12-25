-- CreateEnum
CREATE TYPE "LineProgress" AS ENUM ('received', 'in_progress', 'ready');

-- CreateEnum
CREATE TYPE "LineChangeKind" AS ENUM ('start', 'finish', 'reopen');

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "readyAt" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ticket_line" ADD COLUMN     "completedAt" TIMESTAMPTZ(3),
ADD COLUMN     "progress" "LineProgress" NOT NULL DEFAULT 'received',
ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "line_change" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "lineId" UUID NOT NULL,
    "kind" "LineChangeKind" NOT NULL,
    "revision" INTEGER NOT NULL,
    "reason" TEXT,

    CONSTRAINT "line_change_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "line_change_providerId_shopId_ticketId_actionId_key" ON "line_change"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "line_change_lineId_revision_key" ON "line_change"("lineId", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "action_providerId_shopId_ticketId_actionId_key" ON "action"("providerId", "shopId", "ticketId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_line_providerId_shopId_ticketId_id_key" ON "ticket_line"("providerId", "shopId", "ticketId", "id");

-- AddForeignKey
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_providerId_shopId_ticketId_lineId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "lineId") REFERENCES "ticket_line"("providerId", "shopId", "ticketId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express check constraints, so these are written by hand.
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_revision_check" CHECK ("revision" >= 1);
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_completedAt_check" CHECK (("progress" = 'ready') = ("completedAt" IS NOT NULL));
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_revision_check" CHECK ("revision" >= 2);
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_reason_check" CHECK (("kind" = 'reopen') = ("reason" IS NOT NULL));
ALTER TABLE "line_change" ADD CONSTRAINT "line_change_reason_blank_check" CHECK (btrim("reason") <> '');
