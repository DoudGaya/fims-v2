-- Run after 20261205_cluster_hierarchy.sql. Additive and re-runnable.
-- User confirmed that existing agent household enrollment belongs to FundCo.
BEGIN;
CREATE TABLE IF NOT EXISTS household_programs (
  key TEXT PRIMARY KEY, "clusterId" TEXT NOT NULL REFERENCES clusters(id) ON DELETE RESTRICT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE, authority TEXT NOT NULL,"createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
DO $$
DECLARE target_id TEXT; candidate_count INTEGER; inserted_count INTEGER;
BEGIN
  SELECT COUNT(*),MIN(id) INTO candidate_count,target_id FROM clusters WHERE LOWER(TRIM(title))='fundco ltd (jigawa)';
  IF candidate_count>1 THEN RAISE EXCEPTION 'Ambiguous FundCo programme: resolve duplicate cluster names before migrating'; END IF;
  IF candidate_count=1 THEN
    INSERT INTO household_programs (key,"clusterId",authority)
    VALUES ('household_enrollment',target_id,'Programme ownership confirmed by the FIMS administrator on 8 December 2026: agent household enrollments belong to FundCo.')
    ON CONFLICT (key) DO NOTHING;
    IF EXISTS(SELECT 1 FROM household_programs WHERE key='household_enrollment' AND "clusterId"=target_id AND enabled) THEN
      INSERT INTO household_cluster_attributions ("householdId","clusterId",source)
      SELECT id,target_id,'CONFIRMED_PROGRAM_20261208' FROM households WHERE "agentId" IS NOT NULL
      ON CONFLICT ("householdId") DO NOTHING;
      GET DIAGNOSTICS inserted_count=ROW_COUNT;
      INSERT INTO audit_logs (id,action,"tableName","recordId","newValues",timestamp)
      VALUES ('fundco-backfill-'||md5(clock_timestamp()::text||random()::text),'HOUSEHOLD_PROGRAM_BACKFILL','household_cluster_attributions',target_id,
      jsonb_build_object('inserted',inserted_count,'source','CONFIRMED_PROGRAM_20261208','existingAttributionsPreserved',true),CURRENT_TIMESTAMP);
    END IF;
  END IF;
END $$;
COMMIT;
