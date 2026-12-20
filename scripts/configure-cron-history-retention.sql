-- Apply once in the hosted database as the scheduler owner. Safe to reapply.
-- Scheduler history is an operating log. Seven days are kept: at 90 days the
-- table reached 728 MB on a 941 MB database and slowed every job start.
-- One plain statement a night is enough once the table is small. Runs without
-- a recorded time are bounded by run number instead.
BEGIN;
SELECT cron.schedule('nolto-cron-history-retention', '41 3 * * *', $job$
DELETE FROM cron.job_run_details
WHERE coalesce(end_time, start_time) < now() - interval '7 days'
   OR (end_time IS NULL AND start_time IS NULL
       AND runid < (SELECT max(runid) - 20000 FROM cron.job_run_details))
$job$);
COMMIT;
-- An earlier version used nolto_maintenance.prune_cron_history() and
-- nolto_maintenance.cron_history_cursor. Both are unused now and may be dropped.
-- If the table has already grown, DELETE does not return the space. Clear it
-- once with: TRUNCATE cron.job_run_details; and, when its clean-up is slow,
-- TRUNCATE net._http_response; (stored responses of background calls).
