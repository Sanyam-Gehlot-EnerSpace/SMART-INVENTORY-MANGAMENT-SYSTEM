-- Normalize existing user fields cleanly to match stricter user validation contract
UPDATE "users"
SET "email" = LOWER(BTRIM("email"))
WHERE "email" IS NOT NULL;

UPDATE "users"
SET "name" = CASE
  WHEN LENGTH(REGEXP_REPLACE(BTRIM(REGEXP_REPLACE("name", '[^A-Za-z ]', ' ', 'g')), '\s+', ' ', 'g')) >= 2
    THEN LEFT(REGEXP_REPLACE(BTRIM(REGEXP_REPLACE("name", '[^A-Za-z ]', ' ', 'g')), '\s+', ' ', 'g'), 50)
  ELSE 'Inventory User'
END
WHERE "name" IS NOT NULL;

UPDATE "users"
SET "phone" = CASE
  WHEN REGEXP_REPLACE(COALESCE("phone", ''), '\s+', '', 'g') ~ '^\+?91[6-9][0-9]{9}$'
    THEN RIGHT(REGEXP_REPLACE("phone", '\s+', '', 'g'), 10)
  WHEN REGEXP_REPLACE(COALESCE("phone", ''), '\s+', '', 'g') ~ '^0[6-9][0-9]{9}$'
    THEN RIGHT(REGEXP_REPLACE("phone", '\s+', '', 'g'), 10)
  WHEN REGEXP_REPLACE(COALESCE("phone", ''), '\s+', '', 'g') ~ '^[6-9][0-9]{9}$'
    THEN REGEXP_REPLACE("phone", '\s+', '', 'g')
  ELSE NULL
END
WHERE "phone" IS NOT NULL;
