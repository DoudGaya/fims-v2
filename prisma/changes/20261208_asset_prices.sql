BEGIN;
CREATE TABLE IF NOT EXISTS asset_price_profiles (
 id TEXT PRIMARY KEY,name TEXT NOT NULL,currency TEXT NOT NULL DEFAULT 'NGN',prices JSONB NOT NULL,
 approved BOOLEAN NOT NULL DEFAULT FALSE,source TEXT NOT NULL,"effectiveFrom" TIMESTAMP(3) NOT NULL,
 "effectiveUntil" TIMESTAMP(3),"updatedById" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT asset_price_dates CHECK ("effectiveUntil" IS NULL OR "effectiveUntil">"effectiveFrom")
);
-- Deliberately empty: values remain unpriced until an approved profile is saved.
COMMIT;
