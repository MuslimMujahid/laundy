-- AlterEnum
ALTER TYPE "StaffChangeKind" ADD VALUE 'second_factor_reset';

-- AlterTable
ALTER TABLE "session" ADD COLUMN     "secondFactor" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shopComputerId" UUID;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "twoFactorEnabled" BOOLEAN DEFAULT false;

-- CreateTable
CREATE TABLE "two_factor" (
    "id" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "backupCodes" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "verified" BOOLEAN DEFAULT true,
    "failedVerificationCount" INTEGER DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),

    CONSTRAINT "two_factor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop_computer" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "registeredById" UUID NOT NULL,
    "registeredSessionId" TEXT NOT NULL,
    "registeredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actionId" UUID NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "removedAt" TIMESTAMPTZ(3),
    "removedById" UUID,
    "removedSessionId" TEXT,

    CONSTRAINT "shop_computer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "two_factor_userId_key" ON "two_factor"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "shop_computer_keyHash_key" ON "shop_computer"("keyHash");

-- CreateIndex
CREATE UNIQUE INDEX "shop_computer_shopId_actionId_key" ON "shop_computer"("shopId", "actionId");

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_shopComputerId_fkey" FOREIGN KEY ("shopComputerId") REFERENCES "shop_computer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_providerId_shopId_registeredById_fkey" FOREIGN KEY ("providerId", "shopId", "registeredById") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_providerId_shopId_removedById_fkey" FOREIGN KEY ("providerId", "shopId", "removedById") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_name_check" CHECK (char_length("name") BETWEEN 1 AND 60);

-- Who removed it, when and in which session, or none of them.
ALTER TABLE "shop_computer" ADD CONSTRAINT "shop_computer_removal_check" CHECK (
  num_nulls("removedAt", "removedById", "removedSessionId") IN (0, 3)
);
