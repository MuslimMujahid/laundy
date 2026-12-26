-- CreateTable
CREATE TABLE "shop_details" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "terms" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "membershipId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "actionId" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,

    CONSTRAINT "shop_details_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shop_details_shopId_version_key" ON "shop_details"("shopId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "shop_details_shopId_actionId_key" ON "shop_details"("shopId", "actionId");

-- AddForeignKey
ALTER TABLE "shop_details" ADD CONSTRAINT "shop_details_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_details" ADD CONSTRAINT "shop_details_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

