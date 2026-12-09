BEGIN;
ALTER TABLE farm_delete_requests ALTER COLUMN "farmerId" DROP NOT NULL;
ALTER TABLE farms ALTER COLUMN "farmerId" DROP NOT NULL;
ALTER TABLE farms ADD COLUMN IF NOT EXISTS "farmCity" TEXT, ADD COLUMN IF NOT EXISTS "householdId" TEXT, ADD COLUMN IF NOT EXISTS "capturedById" TEXT, ADD COLUMN IF NOT EXISTS "offlineId" TEXT;
ALTER TABLE farms DROP CONSTRAINT IF EXISTS "farms_farmerId_fkey";
ALTER TABLE farms ADD CONSTRAINT "farms_farmerId_fkey" FOREIGN KEY ("farmerId") REFERENCES farmers(id) ON DELETE RESTRICT ON UPDATE CASCADE;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farms_householdId_fkey') THEN
 ALTER TABLE farms ADD CONSTRAINT "farms_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES households(id) ON DELETE RESTRICT ON UPDATE CASCADE;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='farms_has_owner') THEN
 ALTER TABLE farms ADD CONSTRAINT farms_has_owner CHECK ("farmerId" IS NOT NULL OR "householdId" IS NOT NULL);
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS "farms_householdId_idx" ON farms("householdId");
CREATE UNIQUE INDEX IF NOT EXISTS "farms_capturedById_offlineId_key" ON farms("capturedById","offlineId");
CREATE TABLE IF NOT EXISTS enrollment_reviews (
 id TEXT PRIMARY KEY, "entityType" TEXT NOT NULL CHECK ("entityType" IN ('farmer','farm','household')),
 "recordId" TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'NEEDS_CORRECTION' CHECK (status IN ('NEEDS_CORRECTION','RESUBMITTED','APPROVED')),
 revision INTEGER NOT NULL DEFAULT 1, "assignedToId" TEXT REFERENCES users(id), "requestedById" TEXT NOT NULL REFERENCES users(id),
 reason TEXT NOT NULL, "rejectedFields" TEXT[] NOT NULL, proposal JSONB, "baseUpdatedAt" TIMESTAMP(3) NOT NULL,
 "reviewedById" TEXT REFERENCES users(id), "reviewedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 UNIQUE("entityType","recordId")
);
CREATE INDEX IF NOT EXISTS "enrollment_reviews_assignedToId_status_updatedAt_idx" ON enrollment_reviews("assignedToId",status,"updatedAt");
COMMIT;
