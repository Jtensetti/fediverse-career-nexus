CREATE TABLE public.terms_notice_deliveries (
  version text NOT NULL,
  user_id uuid NOT NULL,
  email_hash text NOT NULL,
  state text NOT NULL DEFAULT 'claimed' CHECK (state IN ('claimed','sent','failed')),
  attempts integer NOT NULL DEFAULT 1,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  PRIMARY KEY (version, user_id),
  UNIQUE (version, email_hash)
);
REVOKE ALL ON public.terms_notice_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.terms_notice_deliveries TO service_role;
ALTER TABLE public.terms_notice_deliveries ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.terms_notice_deliveries IS 'One-time terms notice ledger. Service role only; no policies on purpose.';

CREATE FUNCTION public.terms_notice_audience()
RETURNS TABLE(user_id uuid, email text, confirmed boolean, banned boolean, profile_state text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT u.id, u.email::text, u.email_confirmed_at IS NOT NULL,
    COALESCE(u.banned_until > now(), false),
    CASE WHEN p.id IS NULL THEN 'missing' WHEN p.deleted_at IS NOT NULL THEN 'deleted' ELSE 'active' END
  FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
  WHERE NOT COALESCE(u.is_anonymous, false)
  ORDER BY u.created_at, u.id
$$;
REVOKE ALL ON FUNCTION public.terms_notice_audience() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.terms_notice_audience() TO service_role;

-- Claims one recipient. A failed attempt may be claimed again (at most three attempts);
-- a claimed or sent line is never claimed twice, so a crash cannot cause a second email.
CREATE FUNCTION public.claim_terms_notice(_version text, _user_id uuid, _email_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE n integer;
BEGIN
  INSERT INTO public.terms_notice_deliveries(version, user_id, email_hash)
  VALUES (_version, _user_id, _email_hash) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 1 THEN RETURN true; END IF;
  UPDATE public.terms_notice_deliveries SET state = 'claimed', attempts = attempts + 1, claimed_at = now()
  WHERE version = _version AND user_id = _user_id AND email_hash = _email_hash AND state = 'failed' AND attempts < 3;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;
REVOKE ALL ON FUNCTION public.claim_terms_notice(text, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_terms_notice(text, uuid, text) TO service_role;