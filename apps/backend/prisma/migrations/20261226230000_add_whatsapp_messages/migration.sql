-- CreateEnum
CREATE TYPE "MessageKind" AS ENUM ('received', 'ready');

-- CreateEnum
CREATE TYPE "MessageFailure" AS ENUM ('not_on_whatsapp', 'refused');

-- AlterTable
ALTER TABLE "shop" ADD COLUMN     "whatsappSince" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "whatsappUpdates" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ticket_message" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "kind" "MessageKind" NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,
    "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sendBefore" TIMESTAMPTZ(3) NOT NULL,
    "sentAt" TIMESTAMPTZ(3),
    "failure" "MessageFailure",

    CONSTRAINT "ticket_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_message_nextAttemptAt_idx" ON "ticket_message"("nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_message_ticketId_kind_phone_key" ON "ticket_message"("ticketId", "kind", "phone");

-- AddForeignKey
ALTER TABLE "ticket_message" ADD CONSTRAINT "ticket_message_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_message" ADD CONSTRAINT "ticket_message_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express check constraints, so these are written by hand.

ALTER TABLE "ticket_message" ADD CONSTRAINT "ticket_message_phone_check" CHECK (
  "phone" ~ '^[1-9][0-9]{9,14}$'
);

ALTER TABLE "ticket_message" ADD CONSTRAINT "ticket_message_outcome_check" CHECK (
  "sentAt" IS NULL OR "failure" IS NULL
);
