-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "discountIdr" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "promoId" UUID;

-- AlterTable
ALTER TABLE "correction" ADD COLUMN     "discountIdrAfter" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "discountIdrBefore" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "promo" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "percent" INTEGER,
    "amountIdr" INTEGER,
    "minimumIdr" INTEGER,
    "firstDay" DATE,
    "lastDay" DATE,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" UUID NOT NULL,
    "createdSessionId" TEXT NOT NULL,
    "actionId" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "endedAt" TIMESTAMPTZ(3),
    "endedById" UUID,
    "endedSessionId" TEXT,

    CONSTRAINT "promo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "promo_service" (
    "promoId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,

    CONSTRAINT "promo_service_pkey" PRIMARY KEY ("promoId","serviceId")
);

-- CreateIndex
CREATE UNIQUE INDEX "promo_shopId_actionId_key" ON "promo"("shopId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "promo_providerId_shopId_id_key" ON "promo"("providerId", "shopId", "id");

-- CreateIndex
CREATE INDEX "ticket_shopId_promoId_idx" ON "ticket"("shopId", "promoId");

-- AddForeignKey
ALTER TABLE "promo" ADD CONSTRAINT "promo_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo" ADD CONSTRAINT "promo_providerId_shopId_createdById_fkey" FOREIGN KEY ("providerId", "shopId", "createdById") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo" ADD CONSTRAINT "promo_providerId_shopId_endedById_fkey" FOREIGN KEY ("providerId", "shopId", "endedById") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_service" ADD CONSTRAINT "promo_service_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_service" ADD CONSTRAINT "promo_service_providerId_shopId_promoId_fkey" FOREIGN KEY ("providerId", "shopId", "promoId") REFERENCES "promo"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "promo_service" ADD CONSTRAINT "promo_service_providerId_shopId_serviceId_fkey" FOREIGN KEY ("providerId", "shopId", "serviceId") REFERENCES "service"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_providerId_shopId_promoId_fkey" FOREIGN KEY ("providerId", "shopId", "promoId") REFERENCES "promo"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Prisma can't express check constraints, so these are written by hand.

ALTER TABLE "promo" ADD CONSTRAINT "promo_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 60);

-- A promo takes off either a percentage or an amount.
ALTER TABLE "promo" ADD CONSTRAINT "promo_kind_check" CHECK (num_nonnulls("percent", "amountIdr") = 1);

ALTER TABLE "promo" ADD CONSTRAINT "promo_percent_check" CHECK ("percent" BETWEEN 1 AND 100);

ALTER TABLE "promo" ADD CONSTRAINT "promo_amountIdr_check" CHECK ("amountIdr" > 0);

ALTER TABLE "promo" ADD CONSTRAINT "promo_minimumIdr_check" CHECK ("minimumIdr" > 0);

ALTER TABLE "promo" ADD CONSTRAINT "promo_days_check" CHECK ("lastDay" >= "firstDay");

ALTER TABLE "promo" ADD CONSTRAINT "promo_ended_check" CHECK (num_nulls("endedAt", "endedById", "endedSessionId") IN (0, 3));

-- Every discount goes back to a promo, and leaves something to pay.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_discountIdr_check" CHECK ("discountIdr" = 0 OR ("discountIdr" > 0 AND "promoId" IS NOT NULL AND "totalIdr" > 0));

ALTER TABLE "correction" ADD CONSTRAINT "correction_discountIdr_check" CHECK ("discountIdrBefore" >= 0 AND "discountIdrAfter" >= 0);
