-- Upholding a hide whose period has already ended leaves nothing to carry out.
CREATE OR REPLACE FUNCTION public.dsa_staff_decide(p_case uuid, p jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := public.dsa_require_staff(); c public.dsa_cases; prior public.dsa_decisions; eff public.dsa_decisions; last_done public.dsa_decisions; lvl smallint; new_id uuid;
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
  SELECT * INTO last_done FROM public.dsa_decisions WHERE case_id = p_case AND implementation = 'implemented' ORDER BY level DESC LIMIT 1;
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
    -- The same hide, already carried out by Nolto and since ended: upholding it must not hide the item again.
    WHEN last_done.implementation_proof = 'system' AND v_measure = last_done.measure AND v_scope IS NOT DISTINCT FROM last_done.scope
      AND v_days IS NOT DISTINCT FROM last_done.duration_days AND v_indef = last_done.duration_indefinite THEN 'not_required'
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
