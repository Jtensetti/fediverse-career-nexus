-- Installed in production on 2026-12-23 after the isolated tests passed. Kept here so the
-- schedule can be recreated. Kill switches: backend secrets DSA_INTAKE_ENABLED (no-login
-- notices) and DSA_MAIL_ENABLED (receipts, decisions, operator alerts); anything but "on" is off.
-- With mail off the worker still erases old closed cases but claims and sends nothing.
-- The Vault values are the same ones the other Nolto jobs use; never paste keys here.
-- lovable-cron-fallback-reviewed: event-driven by the WHERE clause; one daily pass for erasure.
BEGIN;
DO $$ BEGIN
  IF (SELECT count(*) FROM vault.secrets WHERE name IN ('nolto_backend_url','nolto_scheduler_service_role')) <> 2 THEN
    RAISE EXCEPTION 'Provision the two scheduler Vault entries first';
  END IF;
  IF to_regclass('public.dsa_outbox') IS NULL THEN RAISE EXCEPTION 'Apply the DSA migration first'; END IF;
END $$;
-- Every five minutes (288 checks a day). The worker is called only when a message is due,
-- plus once a night so old cases are erased even when no mail is waiting.
SELECT cron.schedule('nolto-dsa-mail','3-59/5 * * * *',$job$
  SELECT net.http_post(
    url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_backend_url') || '/functions/v1/dsa-worker',
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' ||
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='nolto_scheduler_service_role')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
  WHERE EXISTS (SELECT 1 FROM public.dsa_outbox WHERE (state IN ('pending','failed') AND next_attempt_at <= now())
      OR (state = 'sending' AND claimed_at < now() - interval '15 minutes'))
    OR (extract(hour FROM now()) = 3 AND extract(minute FROM now()) < 8);
$job$);
-- Hourly (24 runs a day), database only: lifts content holds whose period has ended. Never lifts early.
SELECT cron.schedule('nolto-dsa-expiry','37 * * * *','SELECT public.dsa_expire_restrictions()');
COMMIT;
-- To stop: SELECT cron.unschedule('nolto-dsa-mail'); SELECT cron.unschedule('nolto-dsa-expiry');
