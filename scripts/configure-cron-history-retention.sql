-- Apply once in the hosted database as the scheduler owner. Reapplying keeps progress.
BEGIN;
CREATE SCHEMA IF NOT EXISTS nolto_maintenance;
REVOKE ALL ON SCHEMA nolto_maintenance FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS nolto_maintenance.cron_history_cursor (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  after_run bigint NOT NULL DEFAULT 0,
  next_pass_at timestamptz NOT NULL DEFAULT '-infinity',
  removed_total bigint NOT NULL DEFAULT 0
);
REVOKE ALL ON nolto_maintenance.cron_history_cursor FROM PUBLIC, anon, authenticated;
INSERT INTO nolto_maintenance.cron_history_cursor (singleton) VALUES (true)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION nolto_maintenance.prune_cron_history()
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  cursor_id bigint;
  last_id bigint;
  scanned integer;
  removed integer;
BEGIN
  SELECT after_run INTO cursor_id FROM nolto_maintenance.cron_history_cursor
  WHERE singleton AND next_pass_at <= now() FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN 0; END IF;

  -- Seek on the existing primary key. Saved progress also advances past failures.
  WITH batch AS MATERIALIZED (
    SELECT runid, ctid AS row_location, status, end_time FROM cron.job_run_details
    WHERE runid > cursor_id ORDER BY runid LIMIT 500
  ), pruned AS (
    DELETE FROM cron.job_run_details d
    WHERE d.ctid = ANY (ARRAY(SELECT row_location FROM batch
      WHERE status = 'succeeded' AND end_time < now() - interval '90 days'))
      AND d.status = 'succeeded' AND d.end_time < now() - interval '90 days'
    RETURNING 1
  )
  SELECT max(runid), count(*), (SELECT count(*) FROM pruned)
  INTO last_id, scanned, removed FROM batch;

  UPDATE nolto_maintenance.cron_history_cursor SET
    after_run = CASE WHEN scanned = 500 THEN last_id ELSE 0 END,
    next_pass_at = CASE WHEN scanned = 500 THEN '-infinity'::timestamptz ELSE now() + interval '1 day' END,
    removed_total = removed_total + removed
  WHERE singleton;
  RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION nolto_maintenance.prune_cron_history() FROM PUBLIC, anon, authenticated;
SELECT cron.schedule('nolto-cron-history-retention', '3,13,23,33,43,53 * * * *',
  'SELECT nolto_maintenance.prune_cron_history()');
COMMIT;
