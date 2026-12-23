-- DSA notice-and-action workflow: private cases, decisions with statements of reasons,
-- internal review, authority orders, an email outbox and anonymised statistics.
-- Every table is closed to visitors and members; access goes through the functions below.

CREATE TABLE public.dsa_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_ref text NOT NULL UNIQUE,
  source text NOT NULL CHECK (source IN ('notice','member_report','own_initiative')),
  kind text NOT NULL DEFAULT 'rules' CHECK (kind IN ('illegal','rules')),
  category text NOT NULL DEFAULT 'other' CHECK (length(category) <= 60),
  content_url text CHECK (length(content_url) <= 2000),
  content_type text CHECK (length(content_type) <= 40),
  content_id text CHECK (length(content_id) <= 200),
  explanation text CHECK (length(explanation) <= 5000),
  country text CHECK (length(country) <= 60),
  language text NOT NULL DEFAULT 'sv' CHECK (language IN ('sv','en')),
  reporter_user_id uuid,
  reporter_name text CHECK (length(reporter_name) <= 200),
  reporter_email text CHECK (length(reporter_email) <= 254),
  identity_withheld boolean NOT NULL DEFAULT false,
  good_faith boolean NOT NULL DEFAULT false,
  affected_user_id uuid,
  affected_remote text CHECK (length(affected_remote) <= 500),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','triage','decided','review')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  assigned_to uuid,
  due_at timestamptz,
  automated_detection boolean NOT NULL DEFAULT false,
  content_report_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  erased_at timestamptz
);
CREATE INDEX dsa_cases_reporter_idx ON public.dsa_cases (reporter_user_id) WHERE reporter_user_id IS NOT NULL;
CREATE INDEX dsa_cases_affected_idx ON public.dsa_cases (affected_user_id) WHERE affected_user_id IS NOT NULL;
CREATE INDEX dsa_cases_queue_idx ON public.dsa_cases (status, due_at);

CREATE TABLE public.dsa_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  public_ref text NOT NULL UNIQUE,
  article text NOT NULL CHECK (article IN ('9','10')),
  authority_name text NOT NULL CHECK (length(authority_name) BETWEEN 2 AND 300),
  authority_country text CHECK (length(authority_country) <= 60),
  authority_contact text CHECK (length(authority_contact) <= 300),
  order_reference text CHECK (length(order_reference) <= 300),
  legal_basis text NOT NULL CHECK (length(legal_basis) BETWEEN 3 AND 2000),
  scope text NOT NULL CHECK (length(scope) BETWEEN 3 AND 3000),
  territory text CHECK (length(territory) <= 300),
  content_url text CHECK (length(content_url) <= 2000),
  target_user_id uuid,
  received_at timestamptz NOT NULL,
  received_via text CHECK (length(received_via) <= 200),
  deadline_at timestamptz,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','verified','rejected','responded','closed')),
  verification_note text CHECK (length(verification_note) <= 3000),
  verified_by uuid, verified_at timestamptz,
  receipt_confirmed_at timestamptz,
  effect_given text CHECK (effect_given IN ('full','partial','none')),
  response_summary text CHECK (length(response_summary) <= 5000),
  responded_by uuid, responded_at timestamptz,
  disclosure_delay_until timestamptz,
  disclosure_delay_reason text CHECK (length(disclosure_delay_reason) <= 2000),
  user_informed_at timestamptz, user_informed_by uuid,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.dsa_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id uuid REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.dsa_orders(id) ON DELETE CASCADE,
  actor_id uuid,
  kind text NOT NULL CHECK (length(kind) <= 60),
  detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(case_id, order_id) = 1)
);
CREATE INDEX dsa_events_case_idx ON public.dsa_events (case_id, id);
CREATE INDEX dsa_events_order_idx ON public.dsa_events (order_id, id);

CREATE TABLE public.dsa_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  level smallint NOT NULL CHECK (level IN (1,2,3)),
  decided_by uuid NOT NULL,
  review_result text CHECK (review_result IN ('upheld','reversed','partly_reversed')),
  measure text NOT NULL CHECK (measure IN ('none','warning','visibility_restricted','content_removed','account_suspended','account_terminated','federation_restricted')),
  basis text NOT NULL CHECK (basis IN ('law','rules','none')),
  basis_reference text CHECK (length(basis_reference) <= 500),
  facts text NOT NULL CHECK (length(facts) <= 5000),
  source_kind text NOT NULL CHECK (source_kind IN ('notice','own_initiative','authority_order')),
  explanation text NOT NULL CHECK (length(explanation) <= 5000),
  reporter_note text CHECK (length(reporter_note) <= 2000),
  scope text CHECK (length(scope) <= 1000),
  duration text CHECK (length(duration) <= 300),
  automated_detection boolean NOT NULL DEFAULT false,
  automated_decision boolean NOT NULL DEFAULT false,
  affected_notified boolean NOT NULL DEFAULT false,
  implementation text NOT NULL CHECK (implementation IN ('not_required','pending_manual','implemented')),
  implementation_note text CHECK (length(implementation_note) <= 2000),
  moderation_action_id uuid,
  implemented_by uuid, implemented_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (case_id, level),
  CHECK ((level = 1) = (review_result IS NULL))
);

CREATE TABLE public.dsa_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  decision_id uuid NOT NULL REFERENCES public.dsa_decisions(id) ON DELETE CASCADE,
  party text NOT NULL CHECK (party IN ('reporter','affected')),
  statement text NOT NULL CHECK (length(statement) BETWEEN 1 AND 5000),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','decided')),
  resolved_by_decision uuid REFERENCES public.dsa_decisions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (decision_id, party)
);
CREATE INDEX dsa_appeals_case_idx ON public.dsa_appeals (case_id);
CREATE INDEX dsa_appeals_resolved_idx ON public.dsa_appeals (resolved_by_decision);

CREATE TABLE public.dsa_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  decision_id uuid REFERENCES public.dsa_decisions(id) ON DELETE CASCADE,
  party text NOT NULL CHECK (party IN ('reporter','affected','operator')),
  template text NOT NULL CHECK (template IN ('receipt','decision','implemented','operator_case','operator_appeal')),
  recipient_user_id uuid,
  recipient_email text CHECK (length(recipient_email) <= 254),
  dedupe_key text NOT NULL UNIQUE,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','dead','skipped')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text CHECK (length(last_error) <= 60),
  claimed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX dsa_outbox_due_idx ON public.dsa_outbox (next_attempt_at) WHERE state IN ('pending','failed','sending');
CREATE INDEX dsa_outbox_case_idx ON public.dsa_outbox (case_id);
CREATE INDEX dsa_outbox_decision_idx ON public.dsa_outbox (decision_id);

CREATE TABLE public.dsa_access_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  case_id uuid NOT NULL REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  party text NOT NULL CHECK (party IN ('reporter','affected')),
  outbox_id uuid NOT NULL REFERENCES public.dsa_outbox(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX dsa_access_tokens_case_idx ON public.dsa_access_tokens (case_id);
CREATE INDEX dsa_access_tokens_outbox_idx ON public.dsa_access_tokens (outbox_id);

CREATE TABLE public.dsa_rate_limits (
  key_hash text NOT NULL CHECK (length(key_hash) <= 80),
  window_start timestamptz NOT NULL,
  requests integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key_hash, window_start)
);

REVOKE ALL ON public.dsa_cases, public.dsa_orders, public.dsa_events, public.dsa_decisions, public.dsa_appeals,
  public.dsa_outbox, public.dsa_access_tokens, public.dsa_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dsa_cases, public.dsa_orders, public.dsa_events, public.dsa_decisions, public.dsa_appeals,
  public.dsa_outbox, public.dsa_access_tokens, public.dsa_rate_limits TO service_role;
ALTER TABLE public.dsa_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_appeals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_access_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dsa_rate_limits ENABLE ROW LEVEL SECURITY;

-- The trail is append-only. Only the retention routine may scrub old free text.
CREATE FUNCTION public.dsa_events_append_only() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF coalesce(current_setting('nolto.dsa_retention', true), '') = 'on' THEN RETURN coalesce(NEW, OLD); END IF;
  RAISE EXCEPTION 'The case trail is append-only' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER dsa_events_append_only BEFORE UPDATE OR DELETE ON public.dsa_events
  FOR EACH ROW EXECUTE FUNCTION public.dsa_events_append_only();

CREATE FUNCTION public.dsa_new_ref(p_prefix text) RETURNS text LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT p_prefix || '-' || upper(substr(a, 1, 6) || '-' || substr(a, 7, 6) || '-' || substr(b, 1, 6) || '-' || substr(b, 7, 6))
  FROM (SELECT replace(gen_random_uuid()::text, '-', '') a, replace(gen_random_uuid()::text, '-', '') b) r;
$$;

CREATE FUNCTION public.dsa_log(p_case uuid, p_order uuid, p_kind text, p_detail jsonb DEFAULT '{}') RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.dsa_events(case_id, order_id, actor_id, kind, detail) VALUES (p_case, p_order, (SELECT auth.uid()), p_kind, coalesce(p_detail, '{}'));
$$;

CREATE FUNCTION public.dsa_require_staff(p_admin boolean DEFAULT false) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT public.current_session_is_verified()
     OR NOT (CASE WHEN p_admin THEN public.is_admin(uid) ELSE public.is_moderator(uid) END) THEN
    RAISE EXCEPTION 'Staff access required' USING ERRCODE = '42501';
  END IF;
  RETURN uid;
END $$;

-- Best effort: who published the reported item. Never blocks a report.
CREATE FUNCTION public.dsa_content_owner(p_type text, p_id text) RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE cid uuid; owner uuid;
BEGIN
  IF p_id IS NULL OR p_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN NULL; END IF;
  cid := p_id::uuid;
  CASE p_type
    WHEN 'user' THEN SELECT id INTO owner FROM public.profiles WHERE id = cid;
    WHEN 'article' THEN SELECT user_id INTO owner FROM public.articles WHERE id = cid;
    WHEN 'job' THEN SELECT user_id INTO owner FROM public.job_posts WHERE id = cid;
    WHEN 'event' THEN SELECT user_id INTO owner FROM public.events WHERE id = cid;
    WHEN 'comment' THEN SELECT user_id INTO owner FROM public.post_replies WHERE id = cid;
    WHEN 'post' THEN SELECT a.user_id INTO owner FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to WHERE o.id = cid;
    ELSE owner := NULL;
  END CASE;
  RETURN owner;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;

CREATE FUNCTION public.dsa_notify_member(p_user uuid, p_case uuid, p_text text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_user IS NULL OR NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user) THEN RETURN; END IF;
  INSERT INTO public.notifications(type, recipient_id, content, object_id, object_type)
  VALUES ('dsa_case', p_user, p_text, p_case::text, 'dsa_case');
END $$;

CREATE FUNCTION public.dsa_queue_mail(p_case uuid, p_decision uuid, p_party text, p_template text, p_user uuid, p_email text, p_key text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.dsa_outbox(case_id, decision_id, party, template, recipient_user_id, recipient_email, dedupe_key)
  VALUES (p_case, p_decision, p_party, p_template, p_user, p_email, p_key) ON CONFLICT (dedupe_key) DO NOTHING;
$$;

-- Signed-in reports become cases. A failure here never blocks the report itself.
CREATE FUNCTION public.dsa_case_from_report() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE new_case uuid; ref text := public.dsa_new_ref('NOLTO');
BEGIN
  INSERT INTO public.dsa_cases(public_ref, source, kind, category, content_type, content_id, explanation, reporter_user_id,
    good_faith, affected_user_id, content_report_id, due_at)
  VALUES (ref, 'member_report', 'rules', left(coalesce(NEW.reason, 'other'), 60), left(NEW.content_type, 40), left(NEW.content_id, 200),
    left(NEW.details, 5000), NEW.reporter_id, true, nullif(public.dsa_content_owner(NEW.content_type, NEW.content_id), NEW.reporter_id),
    NEW.id, now() + interval '7 days')
  RETURNING id INTO new_case;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (new_case, NEW.reporter_id, 'received', jsonb_build_object('source', 'member_report'));
  PERFORM public.dsa_notify_member(NEW.reporter_id, new_case, 'Vi har tagit emot din anmälan · We received your report · ' || ref);
  PERFORM public.dsa_queue_mail(new_case, NULL, 'operator', 'operator_case', NULL, NULL, 'operator_case:' || new_case);
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'DSA case could not be opened for report %', NEW.id;
  RETURN NEW;
END $$;
CREATE TRIGGER dsa_case_from_report AFTER INSERT ON public.content_reports
  FOR EACH ROW EXECUTE FUNCTION public.dsa_case_from_report();

-- No-login notice. Called by the backend only, after it has validated the fields.
CREATE FUNCTION public.dsa_submit_notice(p jsonb, p_rate jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE item jsonb; n integer; blocked boolean := false; new_case uuid; ref text := public.dsa_new_ref('NOLTO');
  day timestamptz := date_trunc('day', now());
  withheld boolean := coalesce((p->>'identity_withheld')::boolean, false);
BEGIN
  FOR item IN SELECT * FROM jsonb_array_elements(coalesce(p_rate, '[]')) LOOP
    INSERT INTO public.dsa_rate_limits(key_hash, window_start) VALUES (left(item->>'key', 80), day)
      ON CONFLICT (key_hash, window_start) DO UPDATE SET requests = public.dsa_rate_limits.requests + 1 RETURNING requests INTO n;
    IF n > (item->>'limit')::integer THEN blocked := true; END IF;
  END LOOP;
  IF blocked THEN RETURN jsonb_build_object('error', 'rate_limited'); END IF;
  IF coalesce((p->>'good_faith')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Good-faith statement required' USING ERRCODE = '22023'; END IF;
  IF NOT withheld AND (nullif(p->>'name', '') IS NULL OR nullif(p->>'email', '') IS NULL) THEN
    RAISE EXCEPTION 'Name and email required' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.dsa_cases(public_ref, source, kind, category, content_url, explanation, country, language,
    reporter_name, reporter_email, identity_withheld, good_faith, priority, due_at)
  VALUES (ref, 'notice', 'illegal', coalesce(nullif(p->>'category', ''), 'other'), p->>'url', p->>'explanation', nullif(p->>'country', ''),
    CASE WHEN p->>'language' = 'en' THEN 'en' ELSE 'sv' END,
    CASE WHEN withheld THEN NULL ELSE p->>'name' END, CASE WHEN withheld THEN NULL ELSE lower(p->>'email') END,
    withheld, true, CASE WHEN withheld THEN 'urgent' ELSE 'high' END, now() + interval '3 days')
  RETURNING id INTO new_case;
  INSERT INTO public.dsa_events(case_id, kind, detail) VALUES (new_case, 'received', jsonb_build_object('source', 'notice', 'identity_withheld', withheld));
  IF NOT withheld THEN
    PERFORM public.dsa_queue_mail(new_case, NULL, 'reporter', 'receipt', NULL, lower(p->>'email'), 'receipt:' || new_case);
  END IF;
  PERFORM public.dsa_queue_mail(new_case, NULL, 'operator', 'operator_case', NULL, NULL, 'operator_case:' || new_case);
  RETURN jsonb_build_object('ref', ref, 'receipt_email', NOT withheld);
END $$;

-- Is there a reviewer who has not decided this case before and is not a party to it?
CREATE FUNCTION public.dsa_reviewer_available(p_case uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles r JOIN public.profiles pr ON pr.id = r.user_id AND pr.deleted_at IS NULL
    JOIN public.dsa_cases c ON c.id = p_case
    WHERE (r.role = 'admin' OR (r.role = 'moderator' AND (SELECT coalesce(max(level), 0) FROM public.dsa_decisions WHERE case_id = p_case) < 2))
      AND r.user_id IS DISTINCT FROM c.reporter_user_id AND r.user_id IS DISTINCT FROM c.affected_user_id
      AND r.user_id NOT IN (SELECT decided_by FROM public.dsa_decisions WHERE case_id = p_case));
$$;

-- What one party may see. The reporter never sees the reasons written for the affected person;
-- the affected person never sees the notice text or who reported.
CREATE FUNCTION public.dsa_party_view(p_case uuid, p_party text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'ref', c.public_ref, 'party', p_party, 'status', c.status, 'kind', c.kind, 'created_at', c.created_at,
    'content_url', c.content_url, 'content_type', c.content_type,
    'explanation', CASE WHEN p_party = 'reporter' THEN c.explanation END,
    'decisions', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'level', d.level, 'created_at', d.created_at, 'measure', d.measure, 'review_result', d.review_result,
        'basis', d.basis, 'basis_reference', d.basis_reference,
        'automated_detection', d.automated_detection, 'automated_decision', d.automated_decision,
        'implementation', d.implementation,
        'facts', CASE WHEN p_party = 'affected' THEN d.facts END,
        'source_kind', CASE WHEN p_party = 'affected' THEN d.source_kind END,
        'explanation', CASE WHEN p_party = 'affected' THEN d.explanation ELSE d.reporter_note END,
        'scope', d.scope, 'duration', d.duration) ORDER BY d.level)
      FROM public.dsa_decisions d WHERE d.case_id = c.id AND (p_party = 'reporter' OR d.affected_notified)), '[]'),
    'appeal_open', EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open'),
    'own_appeal_open', EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open' AND a.party = p_party),
    'can_appeal', coalesce((SELECT d.level < 3 AND d.created_at + interval '6 months' > now()
        AND (p_party = 'reporter' OR d.affected_notified)
        AND NOT EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.decision_id = d.id AND a.party = p_party)
      FROM public.dsa_decisions d WHERE d.case_id = c.id ORDER BY d.level DESC LIMIT 1), false),
    'appeal_until', (SELECT d.created_at + interval '6 months' FROM public.dsa_decisions d WHERE d.case_id = c.id ORDER BY d.level DESC LIMIT 1),
    'review_blocked', EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open') AND NOT public.dsa_reviewer_available(c.id))
  FROM public.dsa_cases c WHERE c.id = p_case;
$$;

CREATE FUNCTION public.dsa_file_appeal(p_case uuid, p_party text, p_statement text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c public.dsa_cases; d public.dsa_decisions; appeal uuid;
BEGIN
  IF length(btrim(coalesce(p_statement, ''))) NOT BETWEEN 10 AND 5000 THEN RAISE EXCEPTION 'Explain in 10 to 5000 characters what should be reviewed' USING ERRCODE = '22023'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  SELECT * INTO d FROM public.dsa_decisions WHERE case_id = p_case ORDER BY level DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'There is no decision to review yet' USING ERRCODE = '22023'; END IF;
  IF p_party = 'affected' AND NOT d.affected_notified THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  IF d.level >= 3 THEN RAISE EXCEPTION 'No further internal review is available' USING ERRCODE = '22023'; END IF;
  IF d.created_at + interval '6 months' <= now() THEN RAISE EXCEPTION 'The review period has ended' USING ERRCODE = '22023'; END IF;
  BEGIN
    INSERT INTO public.dsa_appeals(case_id, decision_id, party, statement) VALUES (p_case, d.id, p_party, btrim(p_statement)) RETURNING id INTO appeal;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'A review of this decision was already requested' USING ERRCODE = '23505';
  END;
  UPDATE public.dsa_cases SET status = 'review' WHERE id = p_case;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (p_case, auth.uid(), 'review_requested', jsonb_build_object('party', p_party, 'level', d.level));
  PERFORM public.dsa_queue_mail(p_case, NULL, 'operator', 'operator_appeal', NULL, NULL, 'operator_appeal:' || appeal);
  RETURN jsonb_build_object('ok', true, 'review_blocked', NOT public.dsa_reviewer_available(p_case));
END $$;

-- Members: own cases as reporter, and as affected person once a decision has been communicated.
CREATE FUNCTION public.dsa_my_cases() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT public.current_session_is_active() THEN RAISE EXCEPTION 'Sign-in required' USING ERRCODE = '42501'; END IF;
  RETURN coalesce((SELECT jsonb_agg(v ORDER BY v->>'created_at' DESC) FROM (
    SELECT public.dsa_party_view(c.id, 'reporter') v FROM public.dsa_cases c WHERE c.reporter_user_id = uid
    UNION ALL
    SELECT public.dsa_party_view(c.id, 'affected') FROM public.dsa_cases c WHERE c.affected_user_id = uid
      AND EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id AND d.affected_notified)
    LIMIT 200) s), '[]');
END $$;

CREATE FUNCTION public.dsa_my_appeal(p_case uuid, p_party text, p_statement text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL OR NOT public.current_session_is_active() THEN RAISE EXCEPTION 'Sign-in required' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dsa_cases c WHERE c.id = p_case
      AND ((p_party = 'reporter' AND c.reporter_user_id = uid) OR (p_party = 'affected' AND c.affected_user_id = uid))) THEN
    RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  RETURN public.dsa_file_appeal(p_case, p_party, p_statement);
END $$;

-- Link access for people without a usable sign-in. The backend passes only the token's hash.
CREATE FUNCTION public.dsa_token_case(p_hash text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.dsa_party_view(t.case_id, t.party) FROM public.dsa_access_tokens t WHERE t.token_hash = p_hash AND t.expires_at > now();
$$;
CREATE FUNCTION public.dsa_token_appeal(p_hash text, p_statement text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE t public.dsa_access_tokens;
BEGIN
  SELECT * INTO t FROM public.dsa_access_tokens WHERE token_hash = p_hash AND expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  RETURN public.dsa_file_appeal(t.case_id, t.party, p_statement);
END $$;

-- Staff queue.
CREATE FUNCTION public.dsa_staff_queue(p_all boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.dsa_require_staff();
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.needs_action DESC, q.priority_rank, q.due_at NULLS LAST, q.created_at) FROM (
    SELECT c.id, c.public_ref AS ref, c.source, c.kind, c.category, c.status, c.priority, c.due_at, c.created_at,
      array_position(ARRAY['urgent','high','normal','low'], c.priority) AS priority_rank,
      (SELECT username FROM public.profiles WHERE id = c.assigned_to) AS assignee,
      ap.open_appeal, pend.pending_implementation,
      (ap.open_appeal AND NOT public.dsa_reviewer_available(c.id)) AS review_blocked,
      (c.status IN ('received','triage','review') OR pend.pending_implementation) AS needs_action
    FROM public.dsa_cases c
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open') AS open_appeal) ap
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id AND d.implementation = 'pending_manual') AS pending_implementation) pend
    WHERE p_all OR c.status IN ('received','triage','review') OR pend.pending_implementation
    ORDER BY c.created_at DESC LIMIT 300) q), '[]');
END $$;

CREATE FUNCTION public.dsa_staff_case(p_case uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); lead boolean := public.is_admin(auth.uid()); result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'case', jsonb_build_object('id', c.id, 'ref', c.public_ref, 'source', c.source, 'kind', c.kind, 'category', c.category,
      'content_url', c.content_url, 'content_type', c.content_type, 'content_id', c.content_id, 'explanation', c.explanation,
      'country', c.country, 'language', c.language, 'status', c.status, 'priority', c.priority, 'due_at', c.due_at,
      'created_at', c.created_at, 'automated_detection', c.automated_detection, 'identity_withheld', c.identity_withheld,
      'reporter_kind', CASE WHEN c.reporter_user_id IS NOT NULL THEN 'member' WHEN c.reporter_email IS NOT NULL THEN 'external' ELSE 'none' END,
      'reporter', CASE WHEN lead THEN jsonb_build_object('name', c.reporter_name, 'email', c.reporter_email,
          'username', (SELECT username FROM public.profiles WHERE id = c.reporter_user_id)) END,
      'affected_username', (SELECT username FROM public.profiles WHERE id = c.affected_user_id),
      'affected_remote', c.affected_remote,
      'assignee', (SELECT username FROM public.profiles WHERE id = c.assigned_to),
      'own_party', uid IN (c.reporter_user_id, c.affected_user_id), 'erased', c.erased_at IS NOT NULL),
    'decisions', coalesce((SELECT jsonb_agg((to_jsonb(d) - 'decided_by' - 'implemented_by') || jsonb_build_object(
        'decided_by_me', d.decided_by = uid, 'decider', (SELECT username FROM public.profiles WHERE id = d.decided_by)) ORDER BY d.level)
      FROM public.dsa_decisions d WHERE d.case_id = c.id), '[]'),
    'appeals', coalesce((SELECT jsonb_agg(jsonb_build_object('id', a.id, 'party', a.party, 'statement', a.statement, 'status', a.status,
        'created_at', a.created_at, 'level', (SELECT level FROM public.dsa_decisions WHERE id = a.decision_id)) ORDER BY a.created_at)
      FROM public.dsa_appeals a WHERE a.case_id = c.id), '[]'),
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object('at', e.created_at, 'kind', e.kind, 'detail', e.detail,
        'actor', (SELECT username FROM public.profiles WHERE id = e.actor_id)) ORDER BY e.id)
      FROM public.dsa_events e WHERE e.case_id = c.id), '[]'),
    'mail', coalesce((SELECT jsonb_agg(jsonb_build_object('party', o.party, 'template', o.template, 'state', o.state,
        'attempts', o.attempts, 'created_at', o.created_at, 'sent_at', o.sent_at) ORDER BY o.created_at)
      FROM public.dsa_outbox o WHERE o.case_id = c.id), '[]'),
    'reviewer_available', public.dsa_reviewer_available(c.id),
    'next_level', (SELECT coalesce(max(level), 0) + 1 FROM public.dsa_decisions WHERE case_id = c.id))
  INTO result FROM public.dsa_cases c WHERE c.id = p_case;
  IF result IS NULL THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  RETURN result;
END $$;

CREATE FUNCTION public.dsa_staff_triage(p_case uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases; assignee uuid; affected uuid;
BEGIN
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  assignee := c.assigned_to; affected := c.affected_user_id;
  IF p ? 'assignee' THEN
    IF nullif(p->>'assignee', '') IS NULL THEN assignee := NULL;
    ELSE
      SELECT id INTO assignee FROM public.profiles WHERE username = p->>'assignee' AND deleted_at IS NULL;
      IF assignee IS NULL OR NOT public.is_moderator(assignee) OR assignee IN (c.reporter_user_id, c.affected_user_id) THEN
        RAISE EXCEPTION 'The assignee must be a staff member who is not a party to the case' USING ERRCODE = '22023'; END IF;
    END IF;
  END IF;
  IF p ? 'affected_username' AND nullif(p->>'affected_username', '') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = p_case) THEN RAISE EXCEPTION 'The affected person cannot change after a decision' USING ERRCODE = '22023'; END IF;
    SELECT id INTO affected FROM public.profiles WHERE username = p->>'affected_username';
    IF affected IS NULL THEN RAISE EXCEPTION 'No local account has that username' USING ERRCODE = '22023'; END IF;
  END IF;
  UPDATE public.dsa_cases SET
    assigned_to = assignee, affected_user_id = affected,
    affected_remote = CASE WHEN p ? 'affected_remote' THEN nullif(left(p->>'affected_remote', 500), '') ELSE affected_remote END,
    priority = coalesce(nullif(p->>'priority', ''), priority),
    kind = coalesce(nullif(p->>'kind', ''), kind),
    category = coalesce(nullif(left(p->>'category', 60), ''), category),
    due_at = CASE WHEN p ? 'due_at' THEN nullif(p->>'due_at', '')::timestamptz ELSE due_at END,
    automated_detection = coalesce((p->>'automated_detection')::boolean, automated_detection),
    status = CASE WHEN status = 'received' THEN 'triage' ELSE status END
  WHERE id = p_case;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail)
  VALUES (p_case, uid, 'triage', (p - 'note') || jsonb_build_object('note', left(p->>'note', 2000)));
END $$;

CREATE FUNCTION public.dsa_staff_decide(p_case uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases; prior public.dsa_decisions; lvl smallint; new_id uuid;
  v_measure text := p->>'measure'; v_result text := nullif(p->>'review_result', ''); v_basis text := coalesce(nullif(p->>'basis', ''), 'none');
  v_impl text; notify_affected boolean; ref_text text;
BEGIN
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  IF c.erased_at IS NOT NULL THEN RAISE EXCEPTION 'This case has been erased' USING ERRCODE = '22023'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You cannot decide a case you are a party to' USING ERRCODE = '42501'; END IF;
  SELECT * INTO prior FROM public.dsa_decisions WHERE case_id = p_case ORDER BY level DESC LIMIT 1;
  IF NOT FOUND THEN
    lvl := 1;
    IF v_result IS NOT NULL THEN RAISE EXCEPTION 'A first decision has no review result' USING ERRCODE = '22023'; END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.dsa_appeals WHERE decision_id = prior.id AND status = 'open') THEN
      RAISE EXCEPTION 'This case is already decided and no review is requested' USING ERRCODE = '23505'; END IF;
    lvl := prior.level + 1;
    IF lvl > 3 THEN RAISE EXCEPTION 'No further internal review is available' USING ERRCODE = '22023'; END IF;
    IF EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = p_case AND decided_by = uid) THEN
      RAISE EXCEPTION 'Someone who has not decided this case before must review it' USING ERRCODE = '42501'; END IF;
    IF lvl = 3 AND NOT public.is_admin(uid) THEN RAISE EXCEPTION 'The second review is for an administrator' USING ERRCODE = '42501'; END IF;
    IF v_result IS NULL THEN RAISE EXCEPTION 'State whether the earlier decision is upheld or changed' USING ERRCODE = '22023'; END IF;
    IF v_result = 'upheld' THEN v_measure := prior.measure;
    ELSIF v_measure = prior.measure THEN RAISE EXCEPTION 'A changed decision needs a different measure' USING ERRCODE = '22023'; END IF;
  END IF;
  IF v_measure IS NULL THEN RAISE EXCEPTION 'Choose a measure, or no action' USING ERRCODE = '22023'; END IF;
  IF length(btrim(coalesce(p->>'facts', ''))) < 10 OR length(btrim(coalesce(p->>'explanation', ''))) < 10 THEN
    RAISE EXCEPTION 'Facts and explanation are required' USING ERRCODE = '22023'; END IF;
  IF v_measure <> 'none' AND (v_basis = 'none' OR nullif(btrim(p->>'basis_reference'), '') IS NULL OR nullif(btrim(p->>'scope'), '') IS NULL) THEN
    RAISE EXCEPTION 'A measure needs its legal or rule basis and its scope' USING ERRCODE = '22023'; END IF;
  v_impl := CASE WHEN lvl = 1 AND v_measure = 'none' THEN 'not_required' WHEN lvl > 1 AND v_measure = prior.measure THEN 'not_required' ELSE 'pending_manual' END;
  notify_affected := c.affected_user_id IS NOT NULL AND (v_measure <> 'none'
    OR EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = p_case AND affected_notified));
  BEGIN
    INSERT INTO public.dsa_decisions(case_id, level, decided_by, review_result, measure, basis, basis_reference, facts, source_kind,
      explanation, reporter_note, scope, duration, automated_detection, automated_decision, affected_notified, implementation)
    VALUES (p_case, lvl, uid, v_result, v_measure, v_basis, nullif(btrim(p->>'basis_reference'), ''), btrim(p->>'facts'),
      CASE WHEN c.source = 'own_initiative' THEN 'own_initiative' ELSE 'notice' END,
      btrim(p->>'explanation'), nullif(btrim(p->>'reporter_note'), ''), nullif(btrim(p->>'scope'), ''), nullif(btrim(p->>'duration'), ''),
      coalesce((p->>'automated_detection')::boolean, c.automated_detection), false, notify_affected, v_impl)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Someone else has just decided this case; reload it' USING ERRCODE = '23505';
  END;
  UPDATE public.dsa_appeals SET status = 'decided', resolved_by_decision = new_id WHERE case_id = p_case AND status = 'open';
  UPDATE public.dsa_cases SET status = 'decided', decided_at = coalesce(decided_at, now()) WHERE id = p_case;
  IF c.content_report_id IS NOT NULL THEN
    UPDATE public.content_reports SET status = CASE WHEN v_measure = 'none' THEN 'dismissed' ELSE 'resolved' END,
      reviewed_at = now(), reviewed_by = uid WHERE id = c.content_report_id;
  END IF;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail)
  VALUES (p_case, uid, CASE WHEN lvl = 1 THEN 'decided' ELSE 'review_decided' END,
    jsonb_build_object('level', lvl, 'measure', v_measure, 'review_result', v_result, 'implementation', v_impl,
      'affected_notified', notify_affected, 'affected_unreachable', c.affected_user_id IS NULL AND v_measure <> 'none'));
  ref_text := CASE WHEN lvl = 1 THEN 'Beslut i ärende · Decision in case · ' ELSE 'Omprövning klar · Review completed · ' END || c.public_ref;
  IF c.reporter_user_id IS NOT NULL OR c.reporter_email IS NOT NULL THEN
    PERFORM public.dsa_notify_member(c.reporter_user_id, p_case, ref_text);
    PERFORM public.dsa_queue_mail(p_case, new_id, 'reporter', 'decision', c.reporter_user_id, c.reporter_email, 'decision:' || new_id || ':reporter');
  END IF;
  IF notify_affected THEN
    PERFORM public.dsa_notify_member(c.affected_user_id, p_case, ref_text);
    PERFORM public.dsa_queue_mail(p_case, new_id, 'affected', 'decision', c.affected_user_id, NULL, 'decision:' || new_id || ':affected');
  END IF;
  RETURN jsonb_build_object('decision_id', new_id, 'level', lvl, 'implementation', v_impl);
END $$;

-- A measure or a reversal counts as carried out only when a staff member records it.
-- Account suspensions are checked against the live ban list in both directions.
CREATE FUNCTION public.dsa_staff_implement(p_decision uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); d public.dsa_decisions; c public.dsa_cases; banned boolean; before text;
BEGIN
  SELECT * INTO d FROM public.dsa_decisions WHERE id = p_decision FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Decision not found' USING ERRCODE = '42501'; END IF;
  IF d.implementation <> 'pending_manual' THEN RAISE EXCEPTION 'Nothing is waiting to be carried out for this decision' USING ERRCODE = '23505'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = d.case_id;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  IF length(btrim(coalesce(p->>'note', ''))) < 10 THEN RAISE EXCEPTION 'Describe what was done' USING ERRCODE = '22023'; END IF;
  SELECT measure INTO before FROM public.dsa_decisions WHERE case_id = d.case_id AND level = d.level - 1;
  IF c.affected_user_id IS NOT NULL THEN
    banned := EXISTS (SELECT 1 FROM public.user_bans b WHERE b.user_id = c.affected_user_id AND b.revoked_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now()));
    IF d.measure IN ('account_suspended','account_terminated') AND NOT banned THEN
      RAISE EXCEPTION 'The account is not suspended yet; apply the suspension first' USING ERRCODE = '22023'; END IF;
    IF d.measure NOT IN ('account_suspended','account_terminated') AND before IN ('account_suspended','account_terminated') AND banned THEN
      RAISE EXCEPTION 'The account is still suspended; lift the suspension first' USING ERRCODE = '22023'; END IF;
  END IF;
  IF nullif(p->>'moderation_action_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.moderation_actions WHERE id = (p->>'moderation_action_id')::uuid) THEN
    RAISE EXCEPTION 'That moderation log entry does not exist' USING ERRCODE = '22023'; END IF;
  UPDATE public.dsa_decisions SET implementation = 'implemented', implementation_note = btrim(p->>'note'),
    moderation_action_id = nullif(p->>'moderation_action_id', '')::uuid, implemented_by = uid, implemented_at = now() WHERE id = p_decision;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (d.case_id, uid, 'implemented', jsonb_build_object('level', d.level, 'measure', d.measure));
  IF d.level > 1 AND d.affected_notified THEN
    PERFORM public.dsa_notify_member(c.affected_user_id, d.case_id, 'Beslutet är genomfört · The decision has been carried out · ' || c.public_ref);
    PERFORM public.dsa_queue_mail(d.case_id, d.id, 'affected', 'implemented', c.affected_user_id, NULL, 'implemented:' || d.id || ':affected');
  END IF;
END $$;

-- Staff can open a case for something they found themselves.
CREATE FUNCTION public.dsa_staff_open(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); new_case uuid; affected uuid;
BEGIN
  IF nullif(p->>'affected_username', '') IS NOT NULL THEN
    SELECT id INTO affected FROM public.profiles WHERE username = p->>'affected_username';
    IF affected IS NULL THEN RAISE EXCEPTION 'No local account has that username' USING ERRCODE = '22023'; END IF;
    IF affected = uid THEN RAISE EXCEPTION 'You cannot open a case about yourself' USING ERRCODE = '42501'; END IF;
  END IF;
  IF length(btrim(coalesce(p->>'explanation', ''))) < 10 THEN RAISE EXCEPTION 'Describe what was found' USING ERRCODE = '22023'; END IF;
  INSERT INTO public.dsa_cases(public_ref, source, kind, category, content_url, explanation, affected_user_id, affected_remote, automated_detection, due_at, status)
  VALUES (public.dsa_new_ref('NOLTO'), 'own_initiative', CASE WHEN p->>'kind' = 'illegal' THEN 'illegal' ELSE 'rules' END,
    coalesce(nullif(left(p->>'category', 60), ''), 'other'), nullif(left(p->>'content_url', 2000), ''), btrim(p->>'explanation'), affected,
    nullif(left(p->>'affected_remote', 500), ''), coalesce((p->>'automated_detection')::boolean, false), now() + interval '7 days', 'triage')
  RETURNING id INTO new_case;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (new_case, uid, 'received', jsonb_build_object('source', 'own_initiative'));
  RETURN new_case;
END $$;

-- Authority orders (Articles 9 and 10): administrators only, nothing is released automatically.
CREATE FUNCTION public.dsa_orders() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.dsa_require_staff(true);
  RETURN coalesce((SELECT jsonb_agg((to_jsonb(o) - 'target_user_id' - 'created_by' - 'verified_by' - 'responded_by' - 'user_informed_by') || jsonb_build_object(
      'target_username', (SELECT username FROM public.profiles WHERE id = o.target_user_id),
      'disclosure_blocked', o.disclosure_delay_until IS NOT NULL AND o.disclosure_delay_until > now(),
      'events', coalesce((SELECT jsonb_agg(jsonb_build_object('at', e.created_at, 'kind', e.kind, 'detail', e.detail,
        'actor', (SELECT username FROM public.profiles WHERE id = e.actor_id)) ORDER BY e.id) FROM public.dsa_events e WHERE e.order_id = o.id), '[]'))
    ORDER BY o.created_at DESC) FROM public.dsa_orders o), '[]');
END $$;

CREATE FUNCTION public.dsa_order_create(p jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(true); new_order uuid; target uuid;
BEGIN
  IF nullif(p->>'target_username', '') IS NOT NULL THEN
    SELECT id INTO target FROM public.profiles WHERE username = p->>'target_username';
    IF target IS NULL THEN RAISE EXCEPTION 'No local account has that username' USING ERRCODE = '22023'; END IF;
  END IF;
  INSERT INTO public.dsa_orders(public_ref, article, authority_name, authority_country, authority_contact, order_reference, legal_basis, scope,
    territory, content_url, target_user_id, received_at, received_via, deadline_at, created_by)
  VALUES (public.dsa_new_ref('ORDER'), p->>'article', btrim(p->>'authority_name'), nullif(p->>'authority_country', ''), nullif(p->>'authority_contact', ''),
    nullif(p->>'order_reference', ''), btrim(p->>'legal_basis'), btrim(p->>'scope'), nullif(p->>'territory', ''), nullif(p->>'content_url', ''),
    target, coalesce(nullif(p->>'received_at', '')::timestamptz, now()), nullif(p->>'received_via', ''), nullif(p->>'deadline_at', '')::timestamptz, uid)
  RETURNING id INTO new_order;
  INSERT INTO public.dsa_events(order_id, actor_id, kind, detail) VALUES (new_order, uid, 'order_recorded', jsonb_build_object('article', p->>'article'));
  RETURN new_order;
END $$;

CREATE FUNCTION public.dsa_order_action(p_order uuid, p_action text, p jsonb DEFAULT '{}') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(true); o public.dsa_orders; note text := btrim(coalesce(p->>'note', ''));
BEGIN
  SELECT * INTO o FROM public.dsa_orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE = '42501'; END IF;
  IF o.status IN ('closed','rejected') THEN RAISE EXCEPTION 'This order is closed' USING ERRCODE = '22023'; END IF;
  IF p_action IN ('verify','reject') THEN
    IF o.status <> 'received' THEN RAISE EXCEPTION 'The order was already checked' USING ERRCODE = '23505'; END IF;
    IF length(note) < 10 THEN RAISE EXCEPTION 'Describe how the order and its sender were checked' USING ERRCODE = '22023'; END IF;
    UPDATE public.dsa_orders SET status = CASE p_action WHEN 'verify' THEN 'verified' ELSE 'rejected' END,
      verification_note = note, verified_by = uid, verified_at = now() WHERE id = p_order;
  ELSIF p_action = 'confirm_receipt' THEN
    IF o.receipt_confirmed_at IS NOT NULL THEN RAISE EXCEPTION 'Receipt was already confirmed' USING ERRCODE = '23505'; END IF;
    UPDATE public.dsa_orders SET receipt_confirmed_at = now() WHERE id = p_order;
  ELSIF p_action = 'respond' THEN
    IF o.status <> 'verified' THEN RAISE EXCEPTION 'Only a verified order can be answered' USING ERRCODE = '22023'; END IF;
    IF p->>'effect_given' NOT IN ('full','partial','none') OR length(note) < 10 THEN
      RAISE EXCEPTION 'State the effect given and summarise the answer' USING ERRCODE = '22023'; END IF;
    UPDATE public.dsa_orders SET status = 'responded', effect_given = p->>'effect_given', response_summary = note,
      responded_by = uid, responded_at = now() WHERE id = p_order;
  ELSIF p_action = 'delay_disclosure' THEN
    IF nullif(p->>'until', '') IS NULL OR length(note) < 10 THEN RAISE EXCEPTION 'Give the date and the authority''s reason' USING ERRCODE = '22023'; END IF;
    UPDATE public.dsa_orders SET disclosure_delay_until = (p->>'until')::timestamptz, disclosure_delay_reason = note WHERE id = p_order;
  ELSIF p_action = 'inform_user' THEN
    IF o.user_informed_at IS NOT NULL THEN RAISE EXCEPTION 'The person was already informed' USING ERRCODE = '23505'; END IF;
    IF o.status NOT IN ('verified','responded') THEN RAISE EXCEPTION 'Check the order first' USING ERRCODE = '22023'; END IF;
    IF o.disclosure_delay_until IS NOT NULL AND o.disclosure_delay_until > now() THEN
      RAISE EXCEPTION 'The authority has asked that the person is not informed yet' USING ERRCODE = '22023'; END IF;
    IF length(note) < 10 THEN RAISE EXCEPTION 'Describe how the person was informed' USING ERRCODE = '22023'; END IF;
    UPDATE public.dsa_orders SET user_informed_at = now(), user_informed_by = uid WHERE id = p_order;
  ELSIF p_action = 'close' THEN
    IF o.status <> 'responded' THEN RAISE EXCEPTION 'Answer the order before closing it' USING ERRCODE = '22023'; END IF;
    UPDATE public.dsa_orders SET status = 'closed' WHERE id = p_order;
  ELSE RAISE EXCEPTION 'Unknown action' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.dsa_events(order_id, actor_id, kind, detail) VALUES (p_order, uid, 'order_' || p_action, jsonb_build_object('note', left(note, 2000)) || (p - 'note'));
END $$;

-- Statistics without personal data. The public version hides counts from 1 to 4.
CREATE FUNCTION public.dsa_cell(p_count bigint, p_public boolean) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_public AND p_count BETWEEN 1 AND 4 THEN to_jsonb('<5'::text) ELSE to_jsonb(p_count) END;
$$;
CREATE FUNCTION public.dsa_stats(p_from timestamptz, p_to timestamptz, p_public boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH c AS (SELECT * FROM public.dsa_cases WHERE created_at >= p_from AND created_at < p_to),
  d AS (SELECT d.*, c.created_at AS case_created FROM public.dsa_decisions d JOIN c ON c.id = d.case_id),
  o AS (SELECT * FROM public.dsa_orders WHERE received_at >= p_from AND received_at < p_to AND status <> 'rejected')
  SELECT jsonb_build_object(
    'from', p_from, 'to', p_to, 'public', p_public,
    'cases', public.dsa_cell((SELECT count(*) FROM c), p_public),
    'by_source', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT source k, count(*) n FROM c GROUP BY 1) s), '{}'),
    'by_kind', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT kind k, count(*) n FROM c GROUP BY 1) s), '{}'),
    'by_category', CASE WHEN p_public THEN NULL ELSE coalesce((SELECT jsonb_object_agg(k, n) FROM (SELECT category k, count(*) n FROM c GROUP BY 1) s), '{}') END,
    'undecided', public.dsa_cell((SELECT count(*) FROM c WHERE decided_at IS NULL), p_public),
    'by_measure', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT measure k, count(*) n FROM d WHERE level = 1 GROUP BY 1) s), '{}'),
    'by_basis', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT basis k, count(*) n FROM d WHERE level = 1 AND measure <> 'none' GROUP BY 1) s), '{}'),
    'median_hours_to_decision', CASE WHEN (SELECT count(*) FROM d WHERE level = 1) >= (CASE WHEN p_public THEN 5 ELSE 1 END)
      THEN (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM created_at - case_created) / 3600))::numeric, 1) FROM d WHERE level = 1) END,
    'automated_detection', public.dsa_cell((SELECT count(*) FROM d WHERE level = 1 AND automated_detection), p_public),
    'automated_decisions', public.dsa_cell((SELECT count(*) FROM d WHERE automated_decision), p_public),
    'reviews_requested', public.dsa_cell((SELECT count(*) FROM public.dsa_appeals a JOIN c ON c.id = a.case_id), p_public),
    'review_results', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT review_result k, count(*) n FROM d WHERE level > 1 GROUP BY 1) s), '{}'),
    'reviews_open', public.dsa_cell((SELECT count(*) FROM public.dsa_appeals a JOIN c ON c.id = a.case_id WHERE a.status = 'open'), p_public),
    'orders', coalesce((SELECT jsonb_object_agg(k, public.dsa_cell(n, p_public)) FROM (SELECT 'article_' || article k, count(*) n FROM o GROUP BY 1) s), '{}'),
    'orders_by_country', CASE WHEN p_public THEN NULL ELSE coalesce((SELECT jsonb_object_agg(k, n) FROM (SELECT coalesce(authority_country, 'unknown') k, count(*) n FROM o GROUP BY 1) s), '{}') END,
    'orders_median_hours_to_answer', CASE WHEN (SELECT count(*) FROM o WHERE responded_at IS NOT NULL) >= (CASE WHEN p_public THEN 5 ELSE 1 END)
      THEN (SELECT round((percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM responded_at - received_at) / 3600))::numeric, 1) FROM o WHERE responded_at IS NOT NULL) END);
$$;
CREATE FUNCTION public.dsa_transparency(p_from timestamptz, p_to timestamptz) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.dsa_require_staff();
  IF p_from IS NULL OR p_to IS NULL OR p_to <= p_from THEN RAISE EXCEPTION 'Choose a period' USING ERRCODE = '22023'; END IF;
  RETURN public.dsa_stats(p_from, p_to, false);
END $$;
-- Public: whole calendar years only, so small differences between periods cannot single anyone out.
CREATE FUNCTION public.dsa_public_transparency(p_year integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_year IS NULL OR p_year < 2026 OR p_year > greatest(extract(year FROM now())::integer, 2026) THEN RAISE EXCEPTION 'Unknown year' USING ERRCODE = '22023'; END IF;
  RETURN public.dsa_stats(make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Stockholm'), make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Europe/Stockholm'), true);
END $$;

-- Mail outbox: claimed in small batches, retried with growing pauses, never sent twice once marked sent.
CREATE FUNCTION public.dsa_outbox_pending() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(state, n), '{}') FROM (SELECT state, count(*) n FROM public.dsa_outbox GROUP BY 1) s;
$$;
CREATE FUNCTION public.dsa_claim_outbox(p_limit integer DEFAULT 10) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  WITH due AS (
    SELECT id FROM public.dsa_outbox
    WHERE (state IN ('pending','failed') AND next_attempt_at <= now()) OR (state = 'sending' AND claimed_at < now() - interval '15 minutes')
    ORDER BY created_at LIMIT least(greatest(p_limit, 1), 50) FOR UPDATE SKIP LOCKED),
  claimed AS (
    UPDATE public.dsa_outbox o SET state = 'sending', attempts = o.attempts + 1, claimed_at = now()
    FROM due WHERE o.id = due.id RETURNING o.*)
  SELECT coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'party', q.party, 'template', q.template, 'attempts', q.attempts,
    'language', c.language, 'ref', c.public_ref, 'case_kind', c.kind, 'case_source', c.source, 'created_at', c.created_at,
    'email', coalesce(q.recipient_email, (SELECT u.email FROM auth.users u WHERE u.id = q.recipient_user_id AND u.email_confirmed_at IS NOT NULL)),
    'decision_level', (SELECT level FROM public.dsa_decisions WHERE id = q.decision_id),
    'view', CASE WHEN q.party IN ('reporter','affected') THEN public.dsa_party_view(q.case_id, q.party) END)), '[]')
  INTO result FROM claimed q JOIN public.dsa_cases c ON c.id = q.case_id;
  RETURN result;
END $$;
CREATE FUNCTION public.dsa_finish_outbox(p_id uuid, p_state text, p_error text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_state NOT IN ('sent','failed','skipped','pending') THEN RAISE EXCEPTION 'Unknown state' USING ERRCODE = '22023'; END IF;
  UPDATE public.dsa_outbox SET
    state = CASE WHEN p_state = 'failed' AND attempts >= 6 THEN 'dead' ELSE p_state END,
    attempts = CASE WHEN p_state = 'pending' THEN greatest(attempts - 1, 0) ELSE attempts END,
    sent_at = CASE WHEN p_state = 'sent' THEN now() END,
    last_error = left(p_error, 60),
    next_attempt_at = CASE WHEN p_state = 'failed' THEN now() + (interval '5 minutes' * power(3, least(attempts, 6) - 1)) ELSE next_attempt_at END
  WHERE id = p_id AND state = 'sending';
  IF FOUND AND p_state IN ('sent','failed','skipped') THEN
    INSERT INTO public.dsa_events(case_id, kind, detail)
    SELECT case_id, 'mail_' || state, jsonb_build_object('party', party, 'template', template, 'attempt', attempts) FROM public.dsa_outbox WHERE id = p_id;
  END IF;
END $$;
CREATE FUNCTION public.dsa_issue_token(p_outbox uuid, p_hash text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.dsa_access_tokens WHERE outbox_id = p_outbox;
  INSERT INTO public.dsa_access_tokens(token_hash, case_id, party, outbox_id, expires_at)
  SELECT p_hash, case_id, party, id, now() + interval '200 days' FROM public.dsa_outbox WHERE id = p_outbox AND party IN ('reporter','affected');
  IF NOT FOUND THEN RAISE EXCEPTION 'No link can be issued for this message' USING ERRCODE = '22023'; END IF;
END $$;

-- Retention: 18 months after the last decision (or after receipt when nothing was decided)
-- the free text and contact details are erased; the category and outcome stay for statistics.
CREATE FUNCTION public.dsa_retention() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE ids uuid[];
BEGIN
  DELETE FROM public.dsa_access_tokens WHERE expires_at <= now();
  DELETE FROM public.dsa_rate_limits WHERE window_start < now() - interval '2 days';
  SELECT array_agg(c.id) INTO ids FROM public.dsa_cases c WHERE c.erased_at IS NULL
    AND greatest(c.created_at, coalesce((SELECT max(created_at) FROM public.dsa_decisions d WHERE d.case_id = c.id), c.created_at)) < now() - interval '18 months'
    AND NOT EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open')
    AND NOT EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id AND d.implementation = 'pending_manual');
  IF ids IS NULL THEN RETURN 0; END IF;
  UPDATE public.dsa_cases SET reporter_name = NULL, reporter_email = NULL, reporter_user_id = NULL, affected_user_id = NULL, affected_remote = NULL,
    explanation = NULL, content_url = NULL, content_id = NULL, country = NULL, assigned_to = NULL, erased_at = now() WHERE id = ANY(ids);
  UPDATE public.dsa_decisions SET facts = '', explanation = '', reporter_note = NULL, scope = NULL, duration = NULL, basis_reference = NULL, implementation_note = NULL WHERE case_id = ANY(ids);
  UPDATE public.dsa_appeals SET statement = '-' WHERE case_id = ANY(ids);
  DELETE FROM public.dsa_outbox WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', 'on', true);
  UPDATE public.dsa_events SET detail = jsonb_build_object('erased', true), actor_id = NULL WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', '', true);
  RETURN array_length(ids, 1);
END $$;

REVOKE ALL ON FUNCTION public.dsa_events_append_only(), public.dsa_new_ref(text), public.dsa_log(uuid, uuid, text, jsonb), public.dsa_require_staff(boolean),
  public.dsa_content_owner(text, text), public.dsa_notify_member(uuid, uuid, text), public.dsa_queue_mail(uuid, uuid, text, text, uuid, text, text),
  public.dsa_case_from_report(), public.dsa_submit_notice(jsonb, jsonb), public.dsa_reviewer_available(uuid), public.dsa_party_view(uuid, text),
  public.dsa_file_appeal(uuid, text, text), public.dsa_my_cases(), public.dsa_my_appeal(uuid, text, text), public.dsa_token_case(text),
  public.dsa_token_appeal(text, text), public.dsa_staff_queue(boolean), public.dsa_staff_case(uuid), public.dsa_staff_triage(uuid, jsonb),
  public.dsa_staff_decide(uuid, jsonb), public.dsa_staff_implement(uuid, jsonb), public.dsa_staff_open(jsonb), public.dsa_orders(),
  public.dsa_order_create(jsonb), public.dsa_order_action(uuid, text, jsonb), public.dsa_cell(bigint, boolean),
  public.dsa_stats(timestamptz, timestamptz, boolean), public.dsa_transparency(timestamptz, timestamptz), public.dsa_public_transparency(integer),
  public.dsa_outbox_pending(), public.dsa_claim_outbox(integer), public.dsa_finish_outbox(uuid, text, text), public.dsa_issue_token(uuid, text),
  public.dsa_retention() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dsa_submit_notice(jsonb, jsonb), public.dsa_token_case(text), public.dsa_token_appeal(text, text),
  public.dsa_outbox_pending(), public.dsa_claim_outbox(integer), public.dsa_finish_outbox(uuid, text, text), public.dsa_issue_token(uuid, text),
  public.dsa_retention() TO service_role;
GRANT EXECUTE ON FUNCTION public.dsa_my_cases(), public.dsa_my_appeal(uuid, text, text), public.dsa_staff_queue(boolean), public.dsa_staff_case(uuid),
  public.dsa_staff_triage(uuid, jsonb), public.dsa_staff_decide(uuid, jsonb), public.dsa_staff_implement(uuid, jsonb), public.dsa_staff_open(jsonb),
  public.dsa_orders(), public.dsa_order_create(jsonb), public.dsa_order_action(uuid, text, jsonb), public.dsa_transparency(timestamptz, timestamptz)
  TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.dsa_public_transparency(integer) TO anon, authenticated, service_role;
