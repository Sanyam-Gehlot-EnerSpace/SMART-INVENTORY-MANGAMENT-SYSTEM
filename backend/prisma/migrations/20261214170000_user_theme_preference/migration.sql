-- CreateEnum
CREATE TYPE "ThemePreference" AS ENUM ('CLASSIC', 'OCEAN', 'TEAL', 'LAVENDER', 'SAND', 'SLATE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN "theme" "ThemePreference" NOT NULL DEFAULT 'CLASSIC';
