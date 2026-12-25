-- CreateEnum
CREATE TYPE "StaffChangeKind" AS ENUM ('added', 'access', 'password_link');

-- AlterTable
ALTER TABLE "membership" ADD COLUMN     "revision" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "staff_change" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "kind" "StaffChangeKind" NOT NULL,
    "roles" "StaffRole"[],
    "active" BOOLEAN NOT NULL,
    "authorId" UUID,
    "sessionId" TEXT,
    "actionId" UUID,
    "fingerprint" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_change_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_change_shopId_actionId_key" ON "staff_change"("shopId", "actionId");

-- AddForeignKey
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_providerId_shopId_authorId_fkey" FOREIGN KEY ("providerId", "shopId", "authorId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Every change says what the person may do afterwards.
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_roles_check" CHECK (COALESCE(cardinality("roles"), 0) > 0);

-- The owner and their session, or neither for a command.
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_author_check" CHECK (num_nulls("authorId", "sessionId") IN (0, 2));

-- What an owner sends from a page can be sent twice, except a password link.
ALTER TABLE "staff_change" ADD CONSTRAINT "staff_change_action_check" CHECK (
  num_nulls("actionId", "fingerprint") = CASE WHEN "authorId" IS NOT NULL AND "kind" <> 'password_link' THEN 0 ELSE 2 END
);
