ALTER TABLE "users"
  ADD COLUMN "two_factor_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "two_factor_secret" TEXT,
  ADD COLUMN "two_factor_pending_secret" TEXT,
  ADD COLUMN "two_factor_backup_codes" JSONB NOT NULL DEFAULT '[]'::jsonb;
