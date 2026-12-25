-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('counter', 'processing', 'owner');

-- CreateEnum
CREATE TYPE "SessionContextKind" AS ENUM ('shop', 'remote');

-- CreateEnum
CREATE TYPE "ServiceUnit" AS ENUM ('kg', 'piece');

-- CreateTable
CREATE TABLE "provider" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shop" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "nextTicketNumber" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "userId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_role" (
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "role" "StaffRole" NOT NULL,

    CONSTRAINT "membership_role_pkey" PRIMARY KEY ("membershipId","role")
);

-- CreateTable
CREATE TABLE "session_context" (
    "sessionId" TEXT NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "context" "SessionContextKind" NOT NULL,

    CONSTRAINT "session_context_pkey" PRIMARY KEY ("sessionId")
);

-- CreateTable
CREATE TABLE "service" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "unit" "ServiceUnit" NOT NULL,

    CONSTRAINT "service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_list" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_list_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "rateListId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "amountIdr" INTEGER NOT NULL,

    CONSTRAINT "rate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "intakeAt" TIMESTAMPTZ(3) NOT NULL,
    "promisedAt" TIMESTAMPTZ(3) NOT NULL,
    "timeZone" TEXT NOT NULL,
    "totalIdr" INTEGER NOT NULL,
    "actionId" UUID NOT NULL,

    CONSTRAINT "ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_line" (
    "id" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "shopId" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "serviceId" UUID NOT NULL,
    "rateId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "unit" "ServiceUnit" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPriceIdr" INTEGER NOT NULL,
    "amountIdr" INTEGER NOT NULL,

    CONSTRAINT "ticket_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "action" (
    "shopId" UUID NOT NULL,
    "actionId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "membershipId" UUID NOT NULL,
    "sessionId" TEXT NOT NULL,
    "ticketId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "action_pkey" PRIMARY KEY ("shopId","actionId")
);

-- CreateIndex
CREATE UNIQUE INDEX "shop_providerId_id_key" ON "shop"("providerId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_userId_shopId_key" ON "membership"("userId", "shopId");

-- CreateIndex
CREATE UNIQUE INDEX "membership_providerId_shopId_id_key" ON "membership"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "service_providerId_shopId_id_key" ON "service"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_list_shopId_version_key" ON "rate_list"("shopId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "rate_list_providerId_shopId_id_key" ON "rate_list"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "rate_rateListId_serviceId_key" ON "rate"("rateListId", "serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "rate_providerId_shopId_serviceId_id_key" ON "rate"("providerId", "shopId", "serviceId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_shopId_reference_key" ON "ticket"("shopId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_shopId_actionId_key" ON "ticket"("shopId", "actionId");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_providerId_shopId_id_key" ON "ticket"("providerId", "shopId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_line_ticketId_position_key" ON "ticket_line"("ticketId", "position");

-- AddForeignKey
ALTER TABLE "shop" ADD CONSTRAINT "shop_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_role" ADD CONSTRAINT "membership_role_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_role" ADD CONSTRAINT "membership_role_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_context" ADD CONSTRAINT "session_context_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_context" ADD CONSTRAINT "session_context_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_context" ADD CONSTRAINT "session_context_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service" ADD CONSTRAINT "service_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_list" ADD CONSTRAINT "rate_list_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate" ADD CONSTRAINT "rate_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate" ADD CONSTRAINT "rate_providerId_shopId_rateListId_fkey" FOREIGN KEY ("providerId", "shopId", "rateListId") REFERENCES "rate_list"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate" ADD CONSTRAINT "rate_providerId_shopId_serviceId_fkey" FOREIGN KEY ("providerId", "shopId", "serviceId") REFERENCES "service"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_providerId_shopId_serviceId_rateId_fkey" FOREIGN KEY ("providerId", "shopId", "serviceId", "rateId") REFERENCES "rate"("providerId", "shopId", "serviceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action" ADD CONSTRAINT "action_providerId_shopId_fkey" FOREIGN KEY ("providerId", "shopId") REFERENCES "shop"("providerId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action" ADD CONSTRAINT "action_providerId_shopId_membershipId_fkey" FOREIGN KEY ("providerId", "shopId", "membershipId") REFERENCES "membership"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "action" ADD CONSTRAINT "action_providerId_shopId_ticketId_fkey" FOREIGN KEY ("providerId", "shopId", "ticketId") REFERENCES "ticket"("providerId", "shopId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma can't express check constraints, so these are written by hand.
ALTER TABLE "shop" ADD CONSTRAINT "shop_nextTicketNumber_check" CHECK ("nextTicketNumber" >= 1);
ALTER TABLE "rate_list" ADD CONSTRAINT "rate_list_version_check" CHECK ("version" >= 1);
ALTER TABLE "rate" ADD CONSTRAINT "rate_amountIdr_check" CHECK ("amountIdr" > 0);
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_reference_check" CHECK (btrim("reference") <> '');
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_customerName_check" CHECK (btrim("customerName") <> '');
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_promisedAt_check" CHECK ("promisedAt" > "intakeAt");
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_totalIdr_check" CHECK ("totalIdr" >= 0);
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_unitPriceIdr_check" CHECK ("unitPriceIdr" > 0);
ALTER TABLE "ticket_line" ADD CONSTRAINT "ticket_line_amountIdr_check" CHECK ("amountIdr" >= 0);
