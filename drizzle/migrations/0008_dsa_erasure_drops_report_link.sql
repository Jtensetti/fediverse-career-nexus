-- An erased case no longer points at the member report it came from (that row names the reporter).
CREATE OR REPLACE FUNCTION public.dsa_retention() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE ids uuid[];
BEGIN
  DELETE FROM public.dsa_access_tokens WHERE expires_at <= now();
  DELETE FROM public.dsa_rate_limits WHERE window_start < now() - interval '2 days';
  SELECT array_agg(c.id) INTO ids FROM public.dsa_cases c WHERE c.erased_at IS NULL
    AND c.status = 'decided' AND c.decided_at IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id)
    AND NOT EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open')
    AND NOT EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id AND d.implementation = 'pending_manual')
    AND NOT EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = c.id AND x.lifted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM public.dsa_outbox o WHERE o.case_id = c.id AND o.state IN ('pending','sending','failed'))
    AND greatest(c.decided_at,
      (SELECT max(greatest(d.created_at, coalesce(d.implemented_at, d.created_at))) FROM public.dsa_decisions d WHERE d.case_id = c.id),
      coalesce((SELECT max(x.lifted_at) FROM public.dsa_content_restrictions x WHERE x.case_id = c.id), c.decided_at)) < now() - interval '18 months';
  IF ids IS NULL THEN RETURN 0; END IF;
  UPDATE public.dsa_cases SET reporter_name = NULL, reporter_email = NULL, reporter_user_id = NULL, affected_user_id = NULL, affected_remote = NULL,
    explanation = NULL, content_url = NULL, content_id = NULL, country = NULL, assigned_to = NULL, content_report_id = NULL, erased_at = now() WHERE id = ANY(ids);
  UPDATE public.dsa_decisions SET facts = '', explanation = '', reporter_note = NULL, scope = NULL, duration = NULL, basis_reference = NULL, implementation_note = NULL WHERE case_id = ANY(ids);
  UPDATE public.dsa_appeals SET statement = '-' WHERE case_id = ANY(ids);
  DELETE FROM public.dsa_outbox WHERE case_id = ANY(ids);
  DELETE FROM public.dsa_content_restrictions WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', 'on', true);
  UPDATE public.dsa_events SET detail = jsonb_build_object('erased', true), actor_id = NULL WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', '', true);
  RETURN array_length(ids, 1);
END $$;
