-- DSA final fixes: timed holds end automatically, suspension duration is checked, no partial-visibility
-- measure on items Nolto can only hide completely, review findings.

-- What is really in effect: a hide Nolto carried out counts only while its restriction is still active.
CREATE FUNCTION public.dsa_in_effect(p_case uuid) RETURNS public.dsa_decisions LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE eff public.dsa_decisions;
BEGIN
  SELECT * INTO eff FROM public.dsa_decisions WHERE case_id = p_case AND implementation = 'implemented' ORDER BY level DESC LIMIT 1;
  IF eff.measure IN ('content_removed','visibility_restricted') AND eff.implementation_proof = 'system'
     AND NOT EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = p_case AND x.lifted_at IS NULL) THEN
    eff.measure := 'none'; eff.scope := NULL; eff.duration_days := NULL; eff.duration_indefinite := false;
  END IF;
  RETURN eff;
END $$;

-- Account deletion clears reviewed_by through its foreign key; that must pass. Status changes still go through the case.
CREATE OR REPLACE FUNCTION public.dsa_guard_report_status() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF coalesce(current_setting('nolto.dsa_report', true), '') = 'on' THEN RETURN NEW; END IF;
  IF NEW.status IS NOT DISTINCT FROM OLD.status AND NEW.reviewed_at IS NOT DISTINCT FROM OLD.reviewed_at
     AND (NEW.reviewed_by IS NULL OR NEW.reviewed_by IS NOT DISTINCT FROM OLD.reviewed_by) THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM public.dsa_cases c WHERE c.content_report_id = OLD.id) THEN
    RAISE EXCEPTION 'This report is handled as a case; decide it in the case queue' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

-- Who reported is for administrators only, also in the report list.
DROP POLICY "Moderators can view all reports" ON public.content_reports;
CREATE POLICY "Administrators can view all reports" ON public.content_reports FOR SELECT TO authenticated
  USING (public.is_admin((SELECT auth.uid())));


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
    IF NOT r.o_found OR r.o_owner IS NULL OR r.o_owner IS NOT DISTINCT FROM c.reporter_user_id THEN RAISE EXCEPTION 'No local member content has that id' USING ERRCODE = '22023'; END IF;
    IF affected IS NOT NULL AND affected <> r.o_owner THEN RAISE EXCEPTION 'That item belongs to someone other than the affected person' USING ERRCODE = '22023'; END IF;
    IF r.o_owner = uid THEN RAISE EXCEPTION 'That item belongs to you' USING ERRCODE = '22023'; END IF;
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
  eff := public.dsa_in_effect(p_case);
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
  IF v_measure = 'visibility_restricted' AND (public.dsa_content_state(p_case)->>'supported')::boolean THEN
    RAISE EXCEPTION 'Nolto cannot reduce the visibility of this item without hiding it completely; choose removal or another measure' USING ERRCODE = '22023'; END IF;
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

CREATE OR REPLACE FUNCTION public.dsa_staff_implement(p_decision uuid, p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); d public.dsa_decisions; c public.dsa_cases; eff public.dsa_decisions; ban public.user_bans; banned boolean;
  v_case uuid; before text; is_ban boolean; was_ban boolean; proof text := 'manual'; outcome text;
  hides text[] := ARRAY['content_removed']; bans text[] := ARRAY['account_suspended','account_terminated'];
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
  eff := public.dsa_in_effect(v_case);
  before := coalesce(eff.measure, 'none');
  is_ban := d.measure = ANY(bans); was_ban := before = ANY(bans);
  IF NOT (d.measure = ANY(hides)) AND EXISTS (SELECT 1 FROM public.dsa_content_restrictions x WHERE x.case_id = v_case AND x.lifted_at IS NULL) THEN
    RAISE EXCEPTION 'This case still hides content; restore it with the confirmed restore first' USING ERRCODE = '22023'; END IF;
  IF (is_ban OR was_ban) AND c.affected_user_id IS NOT NULL THEN
    -- The suspension that governs is the one that lasts longest. Nothing here creates or changes a ban.
    SELECT * INTO ban FROM public.user_bans b WHERE b.user_id = c.affected_user_id AND b.revoked_at IS NULL AND (b.expires_at IS NULL OR b.expires_at > now())
      ORDER BY b.expires_at DESC NULLS FIRST LIMIT 1;
    banned := FOUND;
    IF is_ban AND NOT banned THEN RAISE EXCEPTION 'The account is not suspended yet; apply the suspension first' USING ERRCODE = '22023'; END IF;
    IF is_ban AND d.duration_indefinite AND ban.expires_at IS NOT NULL THEN
      RAISE EXCEPTION 'The decision is indefinite but the suspension in the ban list ends on %; correct the suspension first', to_char(ban.expires_at, 'YYYY-MM-DD') USING ERRCODE = '22023'; END IF;
    IF is_ban AND d.duration_days IS NOT NULL AND (ban.expires_at IS NULL
        OR abs(extract(epoch FROM ban.expires_at - (coalesce(ban.created_at, now()) + make_interval(days => d.duration_days)))) > 86400) THEN
      RAISE EXCEPTION 'The decision says % days but the suspension in the ban list %; correct the suspension first', d.duration_days,
        CASE WHEN ban.expires_at IS NULL THEN 'has no end date' ELSE 'runs ' || round(extract(epoch FROM ban.expires_at - coalesce(ban.created_at, now())) / 86400) || ' days' END USING ERRCODE = '22023'; END IF;
    IF NOT is_ban AND banned THEN RAISE EXCEPTION 'The account is still suspended; lift the suspension first' USING ERRCODE = '22023'; END IF;
    proof := 'ban_list'; outcome := CASE WHEN is_ban THEN 'ban_active' ELSE 'ban_lifted' END;
  ELSE
    IF d.measure = ANY(hides) AND (public.dsa_content_state(v_case)->>'supported')::boolean THEN
      RAISE EXCEPTION 'Nolto can hide or restore this item itself; use the confirmed action instead of a note' USING ERRCODE = '22023'; END IF;
    IF coalesce((p->>'confirm_unverified')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Confirm that Nolto cannot check this and that you carried it out yourself' USING ERRCODE = '22023'; END IF;
  END IF;
  IF nullif(p->>'moderation_action_id', '') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.moderation_actions WHERE id = (p->>'moderation_action_id')::uuid) THEN
    RAISE EXCEPTION 'That moderation log entry does not exist' USING ERRCODE = '22023'; END IF;
  PERFORM public.dsa_mark_implemented(p_decision, uid, proof, outcome, btrim(p->>'note'), nullif(p->>'moderation_action_id', '')::uuid);
END $$;

CREATE OR REPLACE FUNCTION public.dsa_staff_apply_content(p_decision uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); d public.dsa_decisions; c public.dsa_cases; eff public.dsa_decisions; v_case uuid;
  kind text; cid uuid; r record; here integer; und text; outcome text; others boolean;
  hides text[] := ARRAY['content_removed']; bans text[] := ARRAY['account_suspended','account_terminated'];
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
  eff := public.dsa_in_effect(v_case);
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


-- Lifts one hide whose period has ended. Shared by the hourly routine (no actor) and the staff fallback.
-- Never lifts early; never shows content that another case hides, that was deleted, or that the ordinary check holds.
CREATE FUNCTION public.dsa_lift_expired(p_restriction uuid, p_uid uuid, p_revision text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE x public.dsa_content_restrictions; c public.dsa_cases; d public.dsa_decisions; v_case uuid; r record; outcome text; others boolean;
BEGIN
  SELECT case_id INTO v_case FROM public.dsa_content_restrictions WHERE id = p_restriction;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restriction not found' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.dsa_cases WHERE id = v_case FOR UPDATE;
  SELECT * INTO x FROM public.dsa_content_restrictions WHERE id = p_restriction FOR UPDATE;
  IF x.lifted_at IS NOT NULL THEN RETURN NULL; END IF;
  IF x.ends_at IS NULL OR x.ends_at > now() THEN RAISE EXCEPTION 'The period of this restriction has not ended; change it through a review' USING ERRCODE = '22023'; END IF;
  SELECT * INTO r FROM public.dsa_content_row(x.content_kind, x.content_id, true);
  IF p_revision IS NOT NULL AND r.o_found AND NOT r.o_deleted AND p_revision IS DISTINCT FROM r.o_revision::text THEN
    RAISE EXCEPTION 'The item changed since you looked at it; reload and check again' USING ERRCODE = '40001'; END IF;
  others := EXISTS (SELECT 1 FROM public.dsa_content_restrictions y WHERE y.id <> x.id AND y.content_kind = x.content_kind AND y.content_id = x.content_id AND y.lifted_at IS NULL);
  outcome := CASE WHEN NOT r.o_found OR r.o_deleted THEN 'content_deleted' WHEN others THEN 'other_restriction_remains'
    WHEN x.underlying_status = 'published' THEN 'restored' WHEN x.underlying_status = 'pending' THEN 'restored_to_review' ELSE 'earlier_rejection_remains' END;
  UPDATE public.dsa_content_restrictions SET lifted_at = now(), lifted_by = p_uid, lift_reason = 'period_ended', lift_outcome = outcome WHERE id = x.id;
  IF outcome IN ('restored','restored_to_review','earlier_rejection_remains') THEN PERFORM public.dsa_set_content_status(x.content_kind, x.content_id, x.underlying_status); END IF;
  INSERT INTO public.dsa_events(case_id, actor_id, kind, detail) VALUES (v_case, p_uid, 'restriction_ended', jsonb_build_object('outcome', outcome, 'automatic', p_uid IS NULL));
  -- A review that only waited for this hide to go away is now carried out; say so once.
  SELECT * INTO d FROM public.dsa_decisions WHERE case_id = v_case AND implementation = 'pending_manual' ORDER BY level DESC LIMIT 1;
  IF FOUND AND d.measure IN ('none','warning') AND NOT EXISTS (SELECT 1 FROM public.dsa_content_restrictions y WHERE y.case_id = v_case AND y.lifted_at IS NULL)
     AND (public.dsa_in_effect(v_case)).measure IS NOT DISTINCT FROM 'none' THEN
    PERFORM public.dsa_mark_implemented(d.id, p_uid, 'system', outcome, 'The period of the restriction ended', NULL);
  ELSIF c.affected_user_id IS NOT NULL THEN
    PERFORM public.dsa_notify_member(c.affected_user_id, v_case, 'Uppdatering i ärende · Update in case · ' || c.public_ref);
    PERFORM public.dsa_queue_mail(v_case, x.decision_id, 'affected', 'restriction_ended', c.affected_user_id, NULL, 'restriction_ended:' || x.id);
  END IF;
  RETURN outcome;
END $$;

CREATE OR REPLACE FUNCTION public.dsa_staff_end_restriction(p_restriction uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases;
BEGIN
  SELECT k.* INTO c FROM public.dsa_cases k JOIN public.dsa_content_restrictions x ON x.case_id = k.id WHERE x.id = p_restriction;
  IF NOT FOUND THEN RAISE EXCEPTION 'Restriction not found' USING ERRCODE = '42501'; END IF;
  IF uid IN (c.reporter_user_id, c.affected_user_id) THEN RAISE EXCEPTION 'You are a party to this case' USING ERRCODE = '42501'; END IF;
  IF coalesce((p->>'confirm')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Confirm the action first' USING ERRCODE = '22023'; END IF;
  RETURN jsonb_build_object('outcome', coalesce(public.dsa_lift_expired(p_restriction, uid, coalesce(p->>'revision', '')), 'already_lifted'));
END $$;

-- Hourly, backend only. One failure never stops the others; a hold that could not be lifted
-- stays in the staff queue as "period ended" with one trail entry a day.
CREATE FUNCTION public.dsa_expire_restrictions() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE rec record; lifted integer := 0; failed integer := 0;
BEGIN
  FOR rec IN SELECT x.id, x.case_id FROM public.dsa_content_restrictions x WHERE x.lifted_at IS NULL AND x.ends_at <= now() ORDER BY x.ends_at LIMIT 200 LOOP
    BEGIN
      IF public.dsa_lift_expired(rec.id, NULL, NULL) IS NOT NULL THEN lifted := lifted + 1; END IF;
    EXCEPTION WHEN OTHERS THEN
      failed := failed + 1;
      IF NOT EXISTS (SELECT 1 FROM public.dsa_events e WHERE e.case_id = rec.case_id AND e.kind = 'restriction_expiry_failed' AND e.created_at > now() - interval '1 day') THEN
        INSERT INTO public.dsa_events(case_id, kind, detail) VALUES (rec.case_id, 'restriction_expiry_failed', jsonb_build_object('code', SQLSTATE));
      END IF;
    END;
  END LOOP;
  RETURN jsonb_build_object('lifted', lifted, 'failed', failed);
END $$;

REVOKE ALL ON FUNCTION public.dsa_in_effect(uuid), public.dsa_lift_expired(uuid, uuid, text), public.dsa_expire_restrictions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dsa_expire_restrictions() TO service_role;
