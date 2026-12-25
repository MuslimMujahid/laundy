-- CreateEnum
CREATE TYPE "OperatingMode" AS ENUM ('web', 'mobile', 'hybrid');

-- AlterTable
ALTER TABLE "shop" ADD COLUMN     "operatingMode" "OperatingMode" NOT NULL DEFAULT 'web';

-- Written by hand: every shop so far runs on the web only. New shops must choose.
ALTER TABLE "shop" ALTER COLUMN "operatingMode" DROP DEFAULT;

-- CreateTable
CREATE TABLE "payment" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "amountIdr" INTEGER NOT NULL,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_providerId_shopId_ticketId_key" ON "payment"("providerId", "shopId", "ticketId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_providerId_shopId_ticketId_actionId_key" ON "payment"("providerId", "shopId", "ticketId", "actionId");

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_providerId_shopId_ticketId_actionId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId", "actionId") REFERENCES "action"("providerId", "shopId", "ticketId", "actionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma can't express check constraints, so this is written by hand.
ALTER TABLE "payment" ADD CONSTRAINT "payment_amountIdr_check" CHECK ("amountIdr" >= 0);
