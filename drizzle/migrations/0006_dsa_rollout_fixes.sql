-- DSA rollout fixes: safe retention, superseded decisions, required duration and reporter note,
-- confirmed hide and restore of local posts, articles and comments, report-status guard.

ALTER TABLE public.dsa_decisions DROP CONSTRAINT dsa_decisions_implementation_check;
ALTER TABLE public.dsa_decisions ADD CONSTRAINT dsa_decisions_implementation_check
  CHECK (implementation IN ('not_required','pending_manual','implemented','superseded'));
ALTER TABLE public.dsa_decisions
  ADD COLUMN duration_days integer CHECK (duration_days BETWEEN 1 AND 3650),
  ADD COLUMN duration_indefinite boolean NOT NULL DEFAULT false,
  ADD COLUMN implementation_proof text CHECK (implementation_proof IN ('system','ban_list','manual')),
  ADD COLUMN implementation_outcome text CHECK (length(implementation_outcome) <= 40);
ALTER TABLE public.dsa_outbox DROP CONSTRAINT dsa_outbox_template_check;
ALTER TABLE public.dsa_outbox ADD CONSTRAINT dsa_outbox_template_check
  CHECK (template IN ('receipt','decision','implemented','restriction_ended','operator_case','operator_appeal'));

-- Content hidden by a decision. Several cases can hide the same item; it comes back only when none remains.
CREATE TABLE public.dsa_content_restrictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.dsa_cases(id) ON DELETE CASCADE,
  decision_id uuid NOT NULL REFERENCES public.dsa_decisions(id) ON DELETE CASCADE,
  content_kind text NOT NULL CHECK (content_kind IN ('post','article','comment')),
  content_id uuid NOT NULL,
  revision_at_hide uuid NOT NULL,
  underlying_status text NOT NULL CHECK (underlying_status IN ('published','pending','rejected')),
  ends_at timestamptz,
  hidden_by uuid NOT NULL,
  hidden_at timestamptz NOT NULL DEFAULT now(),
  lifted_at timestamptz,
  lifted_by uuid,
  lifted_decision_id uuid REFERENCES public.dsa_decisions(id) ON DELETE SET NULL,
  lift_reason text CHECK (lift_reason IN ('decision','period_ended','content_deleted')),
  lift_outcome text CHECK (length(lift_outcome) <= 40)
);
CREATE UNIQUE INDEX dsa_content_restrictions_one_per_case ON public.dsa_content_restrictions (case_id, content_kind, content_id) WHERE lifted_at IS NULL;
CREATE INDEX dsa_content_restrictions_active_idx ON public.dsa_content_restrictions (content_kind, content_id) WHERE lifted_at IS NULL;
CREATE INDEX dsa_content_restrictions_decision_idx ON public.dsa_content_restrictions (decision_id);
CREATE INDEX dsa_content_restrictions_lifted_decision_idx ON public.dsa_content_restrictions (lifted_decision_id);
REVOKE ALL ON public.dsa_content_restrictions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dsa_content_restrictions TO service_role;
ALTER TABLE public.dsa_content_restrictions ENABLE ROW LEVEL SECURITY;

-- Hidden content stays hidden: an edit keeps it hidden and remembers what the ordinary check
-- said; the ordinary review buttons cannot release it.
CREATE FUNCTION public.dsa_hold_restricted_content() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF coalesce(current_setting('nolto.dsa_content', true), '') = 'on' OR NEW.deleted_at IS NOT NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.dsa_content_restrictions r WHERE r.content_kind = TG_ARGV[0] AND r.content_id = NEW.id AND r.lifted_at IS NULL) THEN RETURN NEW; END IF;
  IF NEW.moderation_revision IS NOT DISTINCT FROM OLD.moderation_revision THEN
    IF NEW.moderation_status IS DISTINCT FROM OLD.moderation_status THEN
      RAISE EXCEPTION 'This content is restricted by a decision in a case and can only be released through that case' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  UPDATE public.dsa_content_restrictions r SET underlying_status = NEW.moderation_status
    WHERE r.content_kind = TG_ARGV[0] AND r.content_id = NEW.id AND r.lifted_at IS NULL;
  NEW.moderation_status := 'rejected';
  RETURN NEW;
END $$;
CREATE TRIGGER dsa_hold_restricted_content BEFORE UPDATE ON public.ap_objects FOR EACH ROW EXECUTE FUNCTION public.dsa_hold_restricted_content('post');
CREATE TRIGGER dsa_hold_restricted_content BEFORE UPDATE ON public.articles FOR EACH ROW EXECUTE FUNCTION public.dsa_hold_restricted_content('article');
CREATE TRIGGER dsa_hold_restricted_content BEFORE UPDATE ON public.post_replies FOR EACH ROW EXECUTE FUNCTION public.dsa_hold_restricted_content('comment');

-- A report that has a case is closed by the case decision only, not by the old status buttons.
CREATE FUNCTION public.dsa_guard_report_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF coalesce(current_setting('nolto.dsa_report', true), '') = 'on' THEN RETURN NEW; END IF;
  IF (NEW.status IS DISTINCT FROM OLD.status OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at)
     AND EXISTS (SELECT 1 FROM public.dsa_cases c WHERE c.content_report_id = OLD.id) THEN
    RAISE EXCEPTION 'This report is handled as a case; decide it in the case queue' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER dsa_guard_report_status BEFORE UPDATE ON public.content_reports FOR EACH ROW EXECUTE FUNCTION public.dsa_guard_report_status();

CREATE FUNCTION public.dsa_content_row(p_kind text, p_id uuid, p_lock boolean,
  OUT o_found boolean, OUT o_owner uuid, OUT o_status text, OUT o_revision uuid, OUT o_deleted boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_kind = 'post' THEN
    IF p_lock THEN PERFORM 1 FROM public.ap_objects o WHERE o.id = p_id FOR UPDATE; END IF;
    SELECT true, (SELECT a.user_id FROM public.actors a WHERE a.id = o.attributed_to AND a.is_remote IS NOT TRUE), o.moderation_status, o.moderation_revision, o.deleted_at IS NOT NULL
      INTO o_found, o_owner, o_status, o_revision, o_deleted FROM public.ap_objects o WHERE o.id = p_id;
  ELSIF p_kind = 'article' THEN
    IF p_lock THEN PERFORM 1 FROM public.articles o WHERE o.id = p_id FOR UPDATE; END IF;
    SELECT true, o.user_id, o.moderation_status, o.moderation_revision, o.deleted_at IS NOT NULL
      INTO o_found, o_owner, o_status, o_revision, o_deleted FROM public.articles o WHERE o.id = p_id;
  ELSIF p_kind = 'comment' THEN
    IF p_lock THEN PERFORM 1 FROM public.post_replies o WHERE o.id = p_id FOR UPDATE; END IF;
    SELECT true, o.user_id, o.moderation_status, o.moderation_revision, o.deleted_at IS NOT NULL
      INTO o_found, o_owner, o_status, o_revision, o_deleted FROM public.post_replies o WHERE o.id = p_id;
  END IF;
  o_found := coalesce(o_found, false);
END $$;

CREATE FUNCTION public.dsa_set_content_status(p_kind text, p_id uuid, p_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE now_status text;
BEGIN
  PERFORM set_config('nolto.dsa_content', 'on', true);
  IF p_kind = 'post' THEN UPDATE public.ap_objects SET moderation_status = p_status WHERE id = p_id AND moderation_status <> p_status;
  ELSIF p_kind = 'article' THEN UPDATE public.articles SET moderation_status = p_status WHERE id = p_id AND moderation_status <> p_status;
  ELSE UPDATE public.post_replies SET moderation_status = p_status WHERE id = p_id AND moderation_status <> p_status; END IF;
  PERFORM set_config('nolto.dsa_content', '', true);
  SELECT o_status INTO now_status FROM public.dsa_content_row(p_kind, p_id, false);
  IF now_status IS DISTINCT FROM p_status THEN RAISE EXCEPTION 'The content state could not be changed' USING ERRCODE = '55000'; END IF;
END $$;

-- What Nolto itself can see about the reported item. Nothing here comes from free text.
CREATE FUNCTION public.dsa_content_state(p_case uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE c public.dsa_cases; kind text; cid uuid; r record;
BEGIN
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case;
  kind := CASE WHEN c.content_type IN ('post','article','comment') THEN c.content_type END;
  IF kind IS NULL OR c.content_id IS NULL OR c.content_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN jsonb_build_object('supported', false, 'reason', 'no_local_target'); END IF;
  cid := c.content_id::uuid;
  SELECT * INTO r FROM public.dsa_content_row(kind, cid, false);
  IF NOT r.o_found THEN RETURN jsonb_build_object('supported', false, 'reason', 'not_found'); END IF;
  IF r.o_owner IS NULL THEN RETURN jsonb_build_object('supported', false, 'reason', 'not_local_member_content'); END IF;
  IF c.affected_user_id IS DISTINCT FROM r.o_owner THEN RETURN jsonb_build_object('supported', false, 'reason', 'owner_mismatch'); END IF;
  RETURN jsonb_build_object('supported', true, 'kind', kind, 'deleted', r.o_deleted, 'status', r.o_status, 'revision', r.o_revision,
    'hidden_by_this_case', EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = p_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL),
    'hidden_by_other_case', EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id <> p_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL),
    'edited_since_hidden', EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = p_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL AND x.revision_at_hide <> r.o_revision));
END $$;

CREATE FUNCTION public.dsa_mark_implemented(p_decision uuid, p_uid uuid, p_proof text, p_outcome text, p_note text, p_action uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE d public.dsa_decisions; c public.dsa_cases;
BEGIN
  UPDATE public.dsa_decisions SET implementation = 'implemented', implementation_proof = p_proof, implementation_outcome = p_outcome,
    implementation_note = left(p_note, 2000), moderation_action_id = p_action, implemented_by = p_uid, implemented_at = now()
  WHERE id = p_decision AND implementation = 'pending_manual' RETURNING * INTO d;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nothing is waiting to be carried out for this decision' USING ERRCODE = '23505'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = d.case_id;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail)
  VALUES (d.case_id, p_uid, 'implemented', jsonb_build_object('level', d.level, 'measure', d.measure, 'proof', p_proof, 'outcome', p_outcome));
  IF d.affected_notified AND c.affected_user_id IS NOT NULL THEN
    PERFORM public.dsa_notify_member(c.affected_user_id, d.case_id, 'Uppdatering i ärende · Update in case · ' || c.public_ref);
    PERFORM public.dsa_queue_mail(d.case_id, d.id, 'affected', 'implemented', c.affected_user_id, NULL, 'implemented:' || d.id || ':affected');
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.dsa_party_view(p_case uuid, p_party text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'id', c.id, 'ref', c.public_ref, 'party', p_party, 'status', c.status, 'kind', c.kind, 'created_at', c.created_at,
    'content_url', c.content_url, 'content_type', c.content_type,
    'explanation', CASE WHEN p_party = 'reporter' THEN c.explanation END,
    'decisions', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'level', d.level, 'created_at', d.created_at, 'measure', d.measure, 'review_result', d.review_result,
        'basis', d.basis, 'basis_reference', d.basis_reference,
        'automated_detection', d.automated_detection, 'automated_decision', d.automated_decision,
        'implementation', d.implementation, 'implementation_proof', d.implementation_proof, 'implementation_outcome', d.implementation_outcome,
        'facts', CASE WHEN p_party = 'affected' THEN d.facts END,
        'source_kind', CASE WHEN p_party = 'affected' THEN d.source_kind END,
        'explanation', CASE WHEN p_party = 'affected' THEN d.explanation ELSE d.reporter_note END,
        'scope', d.scope, 'duration', d.duration, 'duration_days', d.duration_days, 'duration_indefinite', d.duration_indefinite) ORDER BY d.level)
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

CREATE OR REPLACE FUNCTION public.dsa_staff_queue(p_all boolean DEFAULT false) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.dsa_require_staff();
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.needs_action DESC, q.priority_rank, q.due_at NULLS LAST, q.created_at) FROM (
    SELECT c.id, c.public_ref AS ref, c.source, c.kind, c.category, c.status, c.priority, c.due_at, c.created_at,
      array_position(ARRAY['urgent','high','normal','low'], c.priority) AS priority_rank,
      (SELECT username FROM public.profiles WHERE id = c.assigned_to) AS assignee,
      ap.open_appeal, pend.pending_implementation, ended.restriction_ended,
      (ap.open_appeal AND NOT public.dsa_reviewer_available(c.id)) AS review_blocked,
      (c.status IN ('received','triage','review') OR pend.pending_implementation OR ended.restriction_ended) AS needs_action
    FROM public.dsa_cases c
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.dsa_appeals a WHERE a.case_id = c.id AND a.status = 'open') AS open_appeal) ap
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.dsa_decisions d WHERE d.case_id = c.id AND d.implementation = 'pending_manual') AS pending_implementation) pend
    CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = c.id AND x.lifted_at IS NULL AND x.ends_at <= now()) AS restriction_ended) ended
    WHERE p_all OR c.status IN ('received','triage','review') OR pend.pending_implementation OR ended.restriction_ended
    ORDER BY c.created_at DESC LIMIT 300) q), '[]');
END $$;

-- Moderators never learn who reported: the reporter's own trail entries carry no name for them.
CREATE OR REPLACE FUNCTION public.dsa_staff_case(p_case uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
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
        'actor', CASE WHEN lead OR e.actor_id IS DISTINCT FROM c.reporter_user_id THEN (SELECT username FROM public.profiles WHERE id = e.actor_id) END) ORDER BY e.id)
      FROM public.dsa_events e WHERE e.case_id = c.id), '[]'),
    'mail', coalesce((SELECT jsonb_agg(jsonb_build_object('party', o.party, 'template', o.template, 'state', o.state,
        'attempts', o.attempts, 'created_at', o.created_at, 'sent_at', o.sent_at) ORDER BY o.created_at)
      FROM public.dsa_outbox o WHERE o.case_id = c.id), '[]'),
    'content', public.dsa_content_state(c.id),
    'restrictions', coalesce((SELECT jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.content_kind, 'hidden_at', x.hidden_at, 'ends_at', x.ends_at,
        'lifted_at', x.lifted_at, 'lift_reason', x.lift_reason, 'lift_outcome', x.lift_outcome,
        'period_ended', x.lifted_at IS NULL AND x.ends_at <= now()) ORDER BY x.hidden_at)
      FROM public.dsa_content_restrictions x WHERE x.case_id = c.id), '[]'),
    'reviewer_available', public.dsa_reviewer_available(c.id),
    'next_level', (SELECT coalesce(max(level), 0) + 1 FROM public.dsa_decisions WHERE case_id = c.id))
  INTO result FROM public.dsa_cases c WHERE c.id = p_case;
  IF result IS NULL THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  RETURN result;
END $$;

-- Triage can also point the case at the local item it is about, before any decision.
CREATE OR REPLACE FUNCTION public.dsa_staff_triage(p_case uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases; assignee uuid; affected uuid; v_type text; v_id text; r record;
BEGIN
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  IF c.erased_at IS NOT NULL THEN RAISE EXCEPTION 'This case has been erased' USING ERRCODE = '22023'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  assignee := c.assigned_to; affected := c.affected_user_id; v_type := c.content_type; v_id := c.content_id;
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
  IF nullif(p->>'content_id', '') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = p_case) THEN RAISE EXCEPTION 'The content cannot change after a decision' USING ERRCODE = '22023'; END IF;
    IF p->>'content_type' NOT IN ('post','article','comment') OR p->>'content_type' IS NULL
       OR p->>'content_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'Give the kind (post, article or comment) and the id of the local item' USING ERRCODE = '22023'; END IF;
    SELECT * INTO r FROM public.dsa_content_row(p->>'content_type', (p->>'content_id')::uuid, false);
    IF NOT r.o_found OR r.o_owner IS NULL THEN RAISE EXCEPTION 'No local member content has that id' USING ERRCODE = '22023'; END IF;
    IF affected IS NOT NULL AND affected <> r.o_owner THEN RAISE EXCEPTION 'That item belongs to someone other than the affected person' USING ERRCODE = '22023'; END IF;
    IF r.o_owner IN (uid, c.reporter_user_id) THEN RAISE EXCEPTION 'That item belongs to you or to the reporter' USING ERRCODE = '22023'; END IF;
    affected := r.o_owner; v_type := p->>'content_type'; v_id := lower(p->>'content_id');
  END IF;
  UPDATE public.dsa_cases SET
    assigned_to = assignee, affected_user_id = affected, content_type = v_type, content_id = v_id,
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

CREATE OR REPLACE FUNCTION public.dsa_staff_decide(p_case uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases; prior public.dsa_decisions; eff public.dsa_decisions; lvl smallint; new_id uuid;
  v_measure text := nullif(p->>'measure', ''); v_result text := nullif(p->>'review_result', ''); v_basis text := coalesce(nullif(p->>'basis', ''), 'none');
  v_ref text := nullif(btrim(p->>'basis_reference'), ''); v_scope text := nullif(btrim(p->>'scope'), '');
  v_days integer := nullif(p->>'duration_days', '')::integer; v_indef boolean := coalesce((p->>'duration_indefinite')::boolean, false);
  v_note text := nullif(btrim(p->>'reporter_note'), ''); v_impl text; notify_affected boolean; ref_text text; has_prior boolean; replaced integer;
BEGIN
  SELECT * INTO c FROM public.dsa_cases WHERE id = p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = '42501'; END IF;
  IF c.erased_at IS NOT NULL THEN RAISE EXCEPTION 'This case has been erased' USING ERRCODE = '22023'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You cannot decide a case you are a party to' USING ERRCODE = '42501'; END IF;
  SELECT * INTO prior FROM public.dsa_decisions WHERE case_id = p_case ORDER BY level DESC LIMIT 1;
  has_prior := FOUND;
  SELECT * INTO eff FROM public.dsa_decisions WHERE case_id = p_case AND implementation = 'implemented' ORDER BY level DESC LIMIT 1;
  IF NOT has_prior THEN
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
    IF v_result = 'upheld' THEN
      v_measure := prior.measure; v_basis := prior.basis; v_ref := prior.basis_reference; v_scope := prior.scope;
      v_days := prior.duration_days; v_indef := prior.duration_indefinite;
    END IF;
  END IF;
  IF v_measure IS NULL THEN RAISE EXCEPTION 'Choose a measure, or no action' USING ERRCODE = '22023'; END IF;
  IF length(btrim(coalesce(p->>'facts', ''))) < 10 OR length(btrim(coalesce(p->>'explanation', ''))) < 10 THEN
    RAISE EXCEPTION 'Facts and explanation are required' USING ERRCODE = '22023'; END IF;
  IF v_measure <> 'none' AND (v_basis = 'none' OR v_ref IS NULL OR v_scope IS NULL) THEN
    RAISE EXCEPTION 'A measure needs its legal or rule basis and its scope' USING ERRCODE = '22023'; END IF;
  IF v_measure IN ('none','warning') THEN v_days := NULL; v_indef := false;
  ELSIF (v_days IS NULL) = (NOT v_indef) THEN
    RAISE EXCEPTION 'State how long the restriction lasts: a number of days, or indefinite' USING ERRCODE = '22023';
  ELSIF v_days IS NOT NULL AND v_days NOT BETWEEN 1 AND 3650 THEN
    RAISE EXCEPTION 'The duration must be between 1 and 3650 days' USING ERRCODE = '22023'; END IF;
  IF has_prior AND v_result <> 'upheld' AND v_measure = prior.measure AND v_scope IS NOT DISTINCT FROM prior.scope
     AND v_days IS NOT DISTINCT FROM prior.duration_days AND v_indef = prior.duration_indefinite THEN
    RAISE EXCEPTION 'A changed decision needs a different measure, scope or duration' USING ERRCODE = '22023'; END IF;
  IF (c.reporter_user_id IS NOT NULL OR c.reporter_email IS NOT NULL) AND length(coalesce(v_note, '')) < 20 THEN
    RAISE EXCEPTION 'Explain the outcome to the reporter in at least 20 characters' USING ERRCODE = '22023'; END IF;
  -- What has really been carried out so far decides whether anything is left to do.
  v_impl := CASE
    WHEN v_measure = 'none' AND coalesce(eff.measure, 'none') IN ('none','warning') THEN 'not_required'
    WHEN v_measure = eff.measure AND v_scope IS NOT DISTINCT FROM eff.scope AND v_days IS NOT DISTINCT FROM eff.duration_days
      AND v_indef = eff.duration_indefinite THEN 'not_required'
    ELSE 'pending_manual' END;
  notify_affected := c.affected_user_id IS NOT NULL AND (v_measure <> 'none'
    OR EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = p_case AND affected_notified));
  BEGIN
    INSERT INTO public.dsa_decisions(case_id, level, decided_by, review_result, measure, basis, basis_reference, facts, source_kind,
      explanation, reporter_note, scope, duration, duration_days, duration_indefinite, automated_detection, automated_decision, affected_notified, implementation)
    VALUES (p_case, lvl, uid, v_result, v_measure, v_basis, v_ref, btrim(p->>'facts'),
      CASE WHEN c.source = 'own_initiative' THEN 'own_initiative' ELSE 'notice' END,
      btrim(p->>'explanation'), v_note, v_scope, CASE WHEN v_indef THEN 'indefinite' WHEN v_days IS NOT NULL THEN v_days || ' days' END, v_days, v_indef,
      coalesce((p->>'automated_detection')::boolean, c.automated_detection), false, notify_affected, v_impl)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Someone else has just decided this case; reload it' USING ERRCODE = '23505';
  END;
  -- An earlier decision that was never carried out can no longer be carried out.
  UPDATE public.dsa_decisions SET implementation = 'superseded' WHERE case_id = p_case AND id <> new_id AND implementation = 'pending_manual';
  GET DIAGNOSTICS replaced = ROW_COUNT;
  UPDATE public.dsa_appeals SET status = 'decided', resolved_by_decision = new_id WHERE case_id = p_case AND status = 'open';
  UPDATE public.dsa_cases SET status = 'decided', decided_at = coalesce(decided_at, now()) WHERE id = p_case;
  IF c.content_report_id IS NOT NULL THEN
    PERFORM set_config('nolto.dsa_report', 'on', true);
    UPDATE public.content_reports SET status = CASE WHEN v_measure = 'none' THEN 'dismissed' ELSE 'resolved' END,
      reviewed_at = now(), reviewed_by = uid WHERE id = c.content_report_id;
    PERFORM set_config('nolto.dsa_report', '', true);
  END IF;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail)
  VALUES (p_case, uid, CASE WHEN lvl = 1 THEN 'decided' ELSE 'review_decided' END,
    jsonb_build_object('level', lvl, 'measure', v_measure, 'review_result', v_result, 'implementation', v_impl, 'superseded', replaced,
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

-- Recording by hand. Suspensions are checked against the ban list; anything Nolto cannot check
-- is stored as a staff statement, never as verified.
CREATE OR REPLACE FUNCTION public.dsa_staff_implement(p_decision uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); d public.dsa_decisions; c public.dsa_cases; eff public.dsa_decisions; banned boolean;
  v_case uuid; before text; is_ban boolean; was_ban boolean; proof text := 'manual'; outcome text;
  hides text[] := ARRAY['visibility_restricted','content_removed']; bans text[] := ARRAY['account_suspended','account_terminated'];
BEGIN
  SELECT case_id INTO v_case FROM public.dsa_decisions WHERE id = p_decision;
  IF NOT FOUND THEN RAISE EXCEPTION 'Decision not found' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = v_case FOR UPDATE;
  SELECT * INTO d FROM public.dsa_decisions WHERE id = p_decision FOR UPDATE;
  IF d.implementation = 'superseded' OR EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = v_case AND level > d.level) THEN
    RAISE EXCEPTION 'A later decision replaced this one; it can no longer be carried out' USING ERRCODE = '23505'; END IF;
  IF d.implementation <> 'pending_manual' THEN RAISE EXCEPTION 'Nothing is waiting to be carried out for this decision' USING ERRCODE = '23505'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  IF length(btrim(coalesce(p->>'note', ''))) < 10 THEN RAISE EXCEPTION 'Describe what was done' USING ERRCODE = '22023'; END IF;
  SELECT * INTO eff FROM public.dsa_decisions WHERE case_id = v_case AND implementation = 'implemented' ORDER BY level DESC LIMIT 1;
  before := coalesce(eff.measure, 'none');
  is_ban := d.measure = ANY(bans); was_ban := before = ANY(bans);
  IF NOT (d.measure = ANY(hides)) AND EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = v_case AND x.lifted_at IS NULL) THEN
    RAISE EXCEPTION 'This case still hides content; restore it with the confirmed restore first' USING ERRCODE = '22023'; END IF;
  IF (is_ban OR was_ban) AND c.affected_user_id IS NOT NULL THEN
    banned := EXISTS (SELECT 1 FROM public.user_bans b WHERE b.user_id = c.affected_user_id AND b.revoked_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now()));
    IF is_ban AND NOT banned THEN RAISE EXCEPTION 'The account is not suspended yet; apply the suspension first' USING ERRCODE = '22023'; END IF;
    IF NOT is_ban AND banned THEN RAISE EXCEPTION 'The account is still suspended; lift the suspension first' USING ERRCODE = '22023'; END IF;
    proof := 'ban_list'; outcome := CASE WHEN is_ban THEN 'ban_active' ELSE 'ban_lifted' END;
  ELSE
    IF (d.measure = ANY(hides) OR before = ANY(hides)) AND (public.dsa_content_state(v_case)->>'supported')::boolean THEN
      RAISE EXCEPTION 'Nolto can hide or restore this item itself; use the confirmed action instead of a note' USING ERRCODE = '22023'; END IF;
    IF coalesce((p->>'confirm_unverified')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm that Nolto cannot check this and that you carried it out yourself' USING ERRCODE = '22023'; END IF;
  END IF;
  IF nullif(p->>'moderation_action_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.moderation_actions WHERE id = (p->>'moderation_action_id')::uuid) THEN
    RAISE EXCEPTION 'That moderation log entry does not exist' USING ERRCODE = '22023'; END IF;
  PERFORM public.dsa_mark_implemented(p_decision, uid, proof, outcome, btrim(p->>'note'), nullif(p->>'moderation_action_id', '')::uuid);
END $$;

-- Hide or restore a local post, article or comment for the newest decision of a case.
-- Runs in one transaction, only after an explicit confirmation that names the revision the staff member saw.
CREATE FUNCTION public.dsa_staff_apply_content(p_decision uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); d public.dsa_decisions; c public.dsa_cases; eff public.dsa_decisions; v_case uuid;
  kind text; cid uuid; r record; here integer; und text; outcome text; others boolean;
  hides text[] := ARRAY['visibility_restricted','content_removed']; bans text[] := ARRAY['account_suspended','account_terminated'];
BEGIN
  SELECT case_id INTO v_case FROM public.dsa_decisions WHERE id = p_decision;
  IF NOT FOUND THEN RAISE EXCEPTION 'Decision not found' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = v_case FOR UPDATE;
  SELECT * INTO d FROM public.dsa_decisions WHERE id = p_decision FOR UPDATE;
  IF d.implementation = 'superseded' OR EXISTS (SELECT 1 FROM public.dsa_decisions WHERE case_id = v_case AND level > d.level) THEN
    RAISE EXCEPTION 'A later decision replaced this one; it can no longer be carried out' USING ERRCODE = '23505'; END IF;
  IF d.implementation <> 'pending_manual' THEN RAISE EXCEPTION 'Nothing is waiting to be carried out for this decision' USING ERRCODE = '23505'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  IF coalesce((p->>'confirm')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the action first' USING ERRCODE = '22023'; END IF;
  kind := CASE WHEN c.content_type IN ('post','article','comment') THEN c.content_type END;
  IF kind IS NULL OR c.content_id IS NULL OR c.content_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'This case names no local post, article or comment that Nolto can check' USING ERRCODE = '22023'; END IF;
  cid := c.content_id::uuid;
  SELECT * INTO r FROM public.dsa_content_row(kind, cid, true);
  IF NOT r.o_found THEN RAISE EXCEPTION 'The item no longer exists' USING ERRCODE = '22023'; END IF;
  IF r.o_owner IS NULL OR c.affected_user_id IS DISTINCT FROM r.o_owner THEN
    RAISE EXCEPTION 'The item does not belong to the affected person of this case' USING ERRCODE = '22023'; END IF;
  IF NOT r.o_deleted AND (p->>'revision') IS DISTINCT FROM r.o_revision::text THEN
    RAISE EXCEPTION 'The item changed since you looked at it; reload and check again' USING ERRCODE = '40001'; END IF;
  SELECT * INTO eff FROM public.dsa_decisions WHERE case_id = v_case AND implementation = 'implemented' ORDER BY level DESC LIMIT 1;
  SELECT count(*) INTO here FROM public.dsa_content_restrictions x WHERE x.case_id = v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL;
  others := EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id <> v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL);
  IF d.measure = ANY(hides) THEN
    IF eff.measure = ANY(bans) AND EXISTS (SELECT 1 FROM public.user_bans b WHERE b.user_id = c.affected_user_id AND b.revoked_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now())) THEN
      RAISE EXCEPTION 'The account is still suspended; lift the suspension first' USING ERRCODE = '22023'; END IF;
    IF r.o_deleted THEN
      UPDATE public.dsa_content_restrictions x SET lifted_at = now(), lifted_by = uid, lifted_decision_id = d.id, lift_reason = 'content_deleted', lift_outcome = 'content_deleted'
        WHERE x.case_id = v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL;
      outcome := 'content_deleted';
    ELSE
      IF here > 0 THEN
        UPDATE public.dsa_content_restrictions x SET decision_id = d.id, ends_at = now() + make_interval(days => d.duration_days)
          WHERE x.case_id = v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL;
      ELSE
        INSERT INTO public.dsa_content_restrictions(case_id, decision_id, content_kind, content_id, revision_at_hide, underlying_status, ends_at, hidden_by)
        VALUES (v_case, d.id, kind, cid, r.o_revision,
          coalesce((SELECT x.underlying_status FROM public.dsa_content_restrictions x WHERE x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL LIMIT 1), r.o_status),
          now() + make_interval(days => d.duration_days), uid);
      END IF;
      PERFORM public.dsa_set_content_status(kind, cid, 'rejected');
      outcome := 'hidden';
    END IF;
  ELSE
    IF here = 0 THEN RAISE EXCEPTION 'This case does not hide this item, so there is nothing to restore here' USING ERRCODE = '22023'; END IF;
    SELECT x.underlying_status INTO und FROM public.dsa_content_restrictions x WHERE x.case_id = v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL LIMIT 1;
    outcome := CASE WHEN r.o_deleted THEN 'content_deleted' WHEN others THEN 'other_restriction_remains'
      WHEN und = 'published' THEN 'restored' WHEN und = 'pending' THEN 'restored_to_review' ELSE 'earlier_rejection_remains' END;
    UPDATE public.dsa_content_restrictions x SET lifted_at = now(), lifted_by = uid, lifted_decision_id = d.id,
      lift_reason = CASE WHEN r.o_deleted THEN 'content_deleted' ELSE 'decision' END, lift_outcome = outcome
      WHERE x.case_id = v_case AND x.content_kind = kind AND x.content_id = cid AND x.lifted_at IS NULL;
    IF NOT r.o_deleted AND NOT others THEN PERFORM public.dsa_set_content_status(kind, cid, und); END IF;
    IF d.measure = ANY(bans) THEN
      INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (v_case, uid, 'content_restriction_lifted', jsonb_build_object('level', d.level, 'outcome', outcome));
      RETURN jsonb_build_object('outcome', outcome, 'implemented', false);
    END IF;
  END IF;
  PERFORM public.dsa_mark_implemented(p_decision, uid, 'system', outcome, 'Carried out by Nolto after staff confirmation', NULL);
  RETURN jsonb_build_object('outcome', outcome, 'implemented', true);
END $$;

-- A time-limited hide does not end by itself. When its period is over the case returns to the
-- queue and a staff member confirms the lifting.
CREATE FUNCTION public.dsa_staff_end_restriction(p_restriction uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); x public.dsa_content_restrictions; c public.dsa_cases; v_case uuid; r record; outcome text; others boolean;
BEGIN
  SELECT case_id INTO v_case FROM public.dsa_content_restrictions WHERE id = p_restriction;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restriction not found' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = v_case FOR UPDATE;
  SELECT * INTO x FROM public.dsa_content_restrictions WHERE id = p_restriction FOR UPDATE;
  IF x.lifted_at IS NOT NULL THEN RAISE EXCEPTION 'This restriction was already lifted' USING ERRCODE = '23505'; END IF;
  IF x.ends_at IS NULL OR x.ends_at > now() THEN RAISE EXCEPTION 'The period of this restriction has not ended; change it through a review' USING ERRCODE = '22023'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  IF coalesce((p->>'confirm')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the action first' USING ERRCODE = '22023'; END IF;
  SELECT * INTO r FROM public.dsa_content_row(x.content_kind, x.content_id, true);
  IF r.o_found AND NOT r.o_deleted AND (p->>'revision') IS DISTINCT FROM r.o_revision::text THEN
    RAISE EXCEPTION 'The item changed since you looked at it; reload and check again' USING ERRCODE = '40001'; END IF;
  others := EXISTS (SELECT 1 FROM public.dsa_content_restrictions y WHERE y.id <> x.id AND y.content_kind = x.content_kind AND y.content_id = x.content_id AND y.lifted_at IS NULL);
  outcome := CASE WHEN NOT r.o_found OR r.o_deleted THEN 'content_deleted' WHEN others THEN 'other_restriction_remains'
    WHEN x.underlying_status = 'published' THEN 'restored' WHEN x.underlying_status = 'pending' THEN 'restored_to_review' ELSE 'earlier_rejection_remains' END;
  UPDATE public.dsa_content_restrictions SET lifted_at = now(), lifted_by = uid, lift_reason = 'period_ended', lift_outcome = outcome WHERE id = x.id;
  IF outcome IN ('restored','restored_to_review','earlier_rejection_remains') THEN PERFORM public.dsa_set_content_status(x.content_kind, x.content_id, x.underlying_status); END IF;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (v_case, uid, 'restriction_ended', jsonb_build_object('outcome', outcome));
  IF c.affected_user_id IS NOT NULL THEN
    PERFORM public.dsa_notify_member(c.affected_user_id, v_case, 'Uppdatering i ärende · Update in case · ' || c.public_ref);
    PERFORM public.dsa_queue_mail(v_case, x.decision_id, 'affected', 'restriction_ended', c.affected_user_id, NULL, 'restriction_ended:' || x.id);
  END IF;
  RETURN jsonb_build_object('outcome', outcome);
END $$;

CREATE OR REPLACE FUNCTION public.dsa_claim_outbox(p_limit integer DEFAULT 10) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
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
    -- A suspended member still gets the notices about the own case: no ban filter here.
    'email', coalesce(q.recipient_email, (SELECT u.email FROM auth.users u WHERE u.id = q.recipient_user_id AND u.email_confirmed_at IS NOT NULL)),
    'decision_level', (SELECT level FROM public.dsa_decisions WHERE id = q.decision_id),
    'outcome', CASE q.template
      WHEN 'implemented' THEN (SELECT implementation_outcome FROM public.dsa_decisions WHERE id = q.decision_id)
      WHEN 'restriction_ended' THEN (SELECT x.lift_outcome FROM public.dsa_content_restrictions x WHERE 'restriction_ended:' || x.id = q.dedupe_key) END,
    'proof', CASE WHEN q.template = 'implemented' THEN (SELECT implementation_proof FROM public.dsa_decisions WHERE id = q.decision_id) ELSE 'system' END,
    'view', CASE WHEN q.party IN ('reporter','affected') THEN public.dsa_party_view(q.case_id, q.party) END)), '[]')
  INTO result FROM claimed q JOIN public.dsa_cases c ON c.id = q.case_id;
  RETURN result;
END $$;

-- Erasure: closed cases only, 18 months after the last decision, carrying-out or lifting.
-- A case that is undecided, under review, waiting to be carried out, still hiding content or
-- still owing someone a message is never erased.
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
    explanation = NULL, content_url = NULL, content_id = NULL, country = NULL, assigned_to = NULL, erased_at = now() WHERE id = ANY(ids);
  UPDATE public.dsa_decisions SET facts = '', explanation = '', reporter_note = NULL, scope = NULL, duration = NULL, basis_reference = NULL, implementation_note = NULL WHERE case_id = ANY(ids);
  UPDATE public.dsa_appeals SET statement = '-' WHERE case_id = ANY(ids);
  DELETE FROM public.dsa_outbox WHERE case_id = ANY(ids);
  DELETE FROM public.dsa_content_restrictions WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', 'on', true);
  UPDATE public.dsa_events SET detail = jsonb_build_object('erased', true), actor_id = NULL WHERE case_id = ANY(ids);
  PERFORM set_config('nolto.dsa_retention', '', true);
  RETURN array_length(ids, 1);
END $$;

REVOKE ALL ON FUNCTION public.dsa_hold_restricted_content(), public.dsa_guard_report_status(), public.dsa_content_row(text, uuid, boolean),
  public.dsa_set_content_status(text, uuid, text), public.dsa_content_state(uuid), public.dsa_mark_implemented(uuid, uuid, text, text, text, uuid),
  public.dsa_staff_apply_content(uuid, jsonb), public.dsa_staff_end_restriction(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dsa_staff_apply_content(uuid, jsonb), public.dsa_staff_end_restriction(uuid, jsonb) TO authenticated, service_role;
