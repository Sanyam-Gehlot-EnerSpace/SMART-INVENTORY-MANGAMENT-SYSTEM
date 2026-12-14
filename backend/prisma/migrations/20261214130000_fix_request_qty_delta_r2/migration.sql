-- Normalize existing DAMAGE, EXPIRED, and WRITE_OFF request rows to store positive qty_delta (Rule R2).
UPDATE "requests"
SET "qty_delta" = ABS("qty_delta")
WHERE "type" IN ('DAMAGE', 'EXPIRED', 'WRITE_OFF')
  AND "qty_delta" < 0;
