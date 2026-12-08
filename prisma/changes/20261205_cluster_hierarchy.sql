-- Additive deployment change. Existing farmer, household and mobile API columns are untouched.
-- The application checks readiness and keeps legacy reads/capture working before this is applied.
BEGIN;
CREATE TABLE IF NOT EXISTS cluster_placements (
  "clusterId" TEXT PRIMARY KEY REFERENCES clusters(id) ON DELETE CASCADE,
  "parentClusterId" TEXT REFERENCES clusters(id) ON DELETE RESTRICT,
  state TEXT, lga TEXT, ward TEXT, "pollingUnit" TEXT, "locationDescription" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT cluster_placement_not_self CHECK ("clusterId"<>"parentClusterId")
);
CREATE INDEX IF NOT EXISTS cluster_placements_parent_idx ON cluster_placements("parentClusterId");
CREATE INDEX IF NOT EXISTS cluster_placements_location_idx ON cluster_placements(state,lga,ward);
CREATE TABLE IF NOT EXISTS agent_cluster_assignments (
  id TEXT PRIMARY KEY, "userId" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "clusterId" TEXT NOT NULL REFERENCES clusters(id) ON DELETE RESTRICT,
  state TEXT,lga TEXT,ward TEXT,"pollingUnit" TEXT,"locationDescription" TEXT,
  "isPrimary" BOOLEAN NOT NULL DEFAULT FALSE,"startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsAt" TIMESTAMP(3),"createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT agent_posting_dates CHECK ("endsAt" IS NULL OR "endsAt">"startsAt")
);
CREATE INDEX IF NOT EXISTS agent_cluster_assignments_user_idx ON agent_cluster_assignments("userId","endsAt");
CREATE INDEX IF NOT EXISTS agent_cluster_assignments_cluster_idx ON agent_cluster_assignments("clusterId");
CREATE UNIQUE INDEX IF NOT EXISTS agent_cluster_assignments_primary_idx ON agent_cluster_assignments("userId") WHERE "isPrimary" AND "endsAt" IS NULL;
CREATE TABLE IF NOT EXISTS household_cluster_attributions (
  "householdId" TEXT PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
  "clusterId" TEXT NOT NULL REFERENCES clusters(id) ON DELETE RESTRICT,
  "assignmentId" TEXT REFERENCES agent_cluster_assignments(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'EXPLICIT_CAPTURE',"createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS household_cluster_attributions_cluster_idx ON household_cluster_attributions("clusterId");
CREATE INDEX IF NOT EXISTS household_cluster_attributions_assignment_idx ON household_cluster_attributions("assignmentId");
-- Lead addresses are personal/contact locations, not verified operational footprints.
-- Keep them on clusters and leave new operational geography unset pending confirmation.
INSERT INTO cluster_placements ("clusterId","locationDescription")
SELECT id,NULLIF(TRIM(description),'') FROM clusters
ON CONFLICT ("clusterId") DO NOTHING;
COMMIT;
