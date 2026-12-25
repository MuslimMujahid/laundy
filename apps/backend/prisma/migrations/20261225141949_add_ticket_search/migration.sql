-- AlterTable
ALTER TABLE "ticket" ADD COLUMN     "customerPhoneDigits" TEXT;

-- Fills in existing tickets by the same rule as toPhoneDigits in the API: only
-- the digits, with a leading 62 as 0. Stays null when there is no digit.
UPDATE "ticket"
SET "customerPhoneDigits" = NULLIF(
  regexp_replace(regexp_replace("customerPhone", '[^0-9]', '', 'g'), '^62', '0'),
  ''
);

-- Prisma can't express check constraints, so this is written by hand.
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_customerPhoneDigits_check" CHECK ("customerPhoneDigits" ~ '^[0-9]+$');

-- CreateIndex
CREATE INDEX "ticket_shopId_readyAt_id_idx" ON "ticket"("shopId", "readyAt", "id");
