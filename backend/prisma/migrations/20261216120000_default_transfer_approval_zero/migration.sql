-- Migrate existing system settings so transfers default to requiring admin approval (transferApprovalQty = 0).
UPDATE "settings"
SET "transfer_approval_qty" = 0,
    "updated_at" = NOW()
WHERE "key" = 'system';
