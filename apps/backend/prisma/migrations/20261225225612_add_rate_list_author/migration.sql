-- AlterTable
ALTER TABLE "rate_list" ADD COLUMN     "actionId" UUID,
ADD COLUMN     "fingerprint" TEXT,
ADD COLUMN     "membershipId" UUID,
ADD COLUMN     "sessionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "rate_list_shopId_actionId_key" ON "rate_list"("shopId", "actionId");

-- AddForeignKey
ALTER TABLE "rate_list" ADD CONSTRAINT "rate_list_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- A list set by an owner says who set it, where and with which request.
ALTER TABLE "rate_list" ADD CONSTRAINT "rate_list_author_check" CHECK (num_nulls("membershipId", "sessionId", "actionId", "fingerprint") IN (0, 4));
