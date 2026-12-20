-- Run only after matching Cloud functions and migrations are deployed.
-- Apply configure-cron-history-retention.sql separately to bound scheduler history.
-- The Vault values are provisioned in the backend runtime; never paste keys here.
BEGIN;
DO $$ BEGIN
  IF (SELECT count(*) FROM vault.secrets WHERE name IN ('nolto_backend_url','nolto_scheduler_service_role')) <> 2 THEN
    RAISE EXCEPTION 'Provision the two scheduler Vault entries first';
  END IF;
  IF to_regclass('public.deletion_requests') IS NULL THEN RAISE EXCEPTION 'Apply privacy migrations first'; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS nolto_maintenance;
REVOKE ALL ON SCHEMA nolto_maintenance FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION nolto_maintenance.run_privacy_maintenance()
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $privacy$
DECLARE held_lease uuid;
BEGIN
  -- Soft-deleted accounts, retained content and image cleanup still use the
  -- full worker. A periodic full pass also picks up future worker tasks.
  IF extract(minute FROM now()) = 7
    OR EXISTS (SELECT 1 FROM public.deletion_requests)
    OR EXISTS (SELECT 1 FROM public.deletion_media WHERE NOT source_removed)
    OR EXISTS (SELECT 1 FROM public.profiles WHERE deleted_at IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.post_image_uploads WHERE state <> 'attached' AND expires_at <= now())
  THEN
    PERFORM net.http_post(
      url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_backend_url') || '/functions/v1/privacy-maintenance',
      headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_scheduler_service_role')),
      body := '{}'::jsonb, timeout_milliseconds := 60000);
    RETURN;
  END IF;

  -- Only SQL expiry work remains. Keep the worker lease.
  held_lease := public.claim_privacy_worker();
  IF held_lease IS NULL THEN RETURN; END IF;
  PERFORM public.purge_expired_private_metadata();
  PERFORM public.purge_mastodon_metadata();
  DELETE FROM public.privacy_worker_lease WHERE lease_id = held_lease;
END
$privacy$;
REVOKE ALL ON FUNCTION nolto_maintenance.run_privacy_maintenance() FROM PUBLIC, anon, authenticated;
-- Every five minutes (288 runs a day). The offset keeps minute 7, which the
-- function uses for its periodic full pass. A per-minute schedule kept the
-- smallest instance busy enough that jobs failed to start.
SELECT cron.schedule('nolto-privacy-maintenance','2-59/5 * * * *','SELECT nolto_maintenance.run_privacy_maintenance()');
-- The delivery worker visits every partition when none is specified. Calling it
-- directly avoids the legacy coordinator's 16 extra invocations and false success summary.
-- Leave eligibility and recovery to the worker. Skip the HTTP call only when
-- there are no unfinished deliveries in any partition.
SELECT cron.schedule('nolto-federation-delivery','* * * * *',$job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_backend_url') || '/functions/v1/federation',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_scheduler_service_role')),
    body := '{"limit":5}'::jsonb, timeout_milliseconds := 60000)
  WHERE EXISTS (
    SELECT 1 FROM public.federation_queue_partitioned
    WHERE status IN ('pending', 'retry', 'processing')
  );
$job$);
SELECT cron.schedule('federation-cleanup-hourly','0 * * * *',$job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_backend_url') || '/functions/v1/cleanup-scheduler',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_scheduler_service_role')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);
SELECT cron.schedule('event-scheduler-daily','0 8 * * *',$job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_backend_url') || '/functions/v1/event-scheduler',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_scheduler_service_role')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
$job$);
SELECT cron.alter_job(job_id:=jobid,active:=false) FROM cron.job WHERE jobname IN ('scheduled-data-wipe','federation-coordinator');
COMMIT;
SELECT jobname,schedule,active FROM cron.job ORDER BY jobname;
