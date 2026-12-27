-- CreateEnum
CREATE TYPE "Language" AS ENUM ('en', 'id');

-- AlterTable
ALTER TABLE "membership" ADD COLUMN     "language" "Language";
