-- Local/disposable database regression only. Never run against a hosted project.
DO $guard$ BEGIN
  IF current_database() NOT LIKE 'nolto_fresh_%'
    AND coalesce(current_setting('nolto.fresh_install_guard',true),'')<>'isolated-ci' THEN
    RAISE EXCEPTION 'Like-notification regression requires an isolated database';
  END IF;
END $guard$;
BEGIN;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('f0928c00-1000-4000-8000-000000000001','like-owner@example.invalid',now(),'{"preferred_username":"like_owner"}'),
('f0928c00-1000-4000-8000-000000000002','like-fan@example.invalid',now(),'{"preferred_username":"like_fan"}'),
('f0928c00-1000-4000-8000-000000000003','like-blocked@example.invalid',now(),'{"preferred_username":"like_blocked"}');
SELECT public.ensure_local_actor(id,'-----BEGIN PRIVATE KEY-----x','-----BEGIN PUBLIC KEY-----x',true) FROM auth.users WHERE id::text LIKE 'f0928c00-%';
INSERT INTO auth.sessions(id,user_id) VALUES
('f0928c00-2000-4000-8000-000000000001','f0928c00-1000-4000-8000-000000000001'),
('f0928c00-2000-4000-8000-000000000002','f0928c00-1000-4000-8000-000000000002');
INSERT INTO public.ap_objects(id,type,content,attributed_to)
  SELECT v.id::uuid,'Note',v.body::jsonb,a.id FROM public.actors a, (VALUES
    ('f0928c00-3000-4000-8000-000000000001','{"type":"Note","content":"Synthetic post","to":["https://www.w3.org/ns/activitystreams#Public"]}'),
    ('f0928c00-3000-4000-8000-000000000002','{"type":"Note","content":"Synthetic reply","rootPost":"f0928c00-3000-4000-8000-000000000001","to":["https://www.w3.org/ns/activitystreams#Public"]}')
  ) v(id,body) WHERE a.user_id='f0928c00-1000-4000-8000-000000000001' AND NOT a.is_remote;
INSERT INTO public.user_blocks(blocker_id,blocked_user_id) VALUES('f0928c00-1000-4000-8000-000000000001','f0928c00-1000-4000-8000-000000000003');

SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0928c00-1000-4000-8000-000000000002","session_id":"f0928c00-2000-4000-8000-000000000002","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
INSERT INTO public.reactions(target_type,target_id,user_id,reaction) VALUES
('post','f0928c00-3000-4000-8000-000000000001',auth.uid(),'love'),
('reply','f0928c00-3000-4000-8000-000000000002',auth.uid(),'support');
DO $test$ BEGIN
  IF (SELECT count(*) FROM public.reactions WHERE user_id=auth.uid())<>2 THEN RAISE EXCEPTION 'A member cannot read their own reactions'; END IF;
END $test$;
RESET ROLE;
-- Taken back and given again, the author's own, and from someone the author blocked.
DELETE FROM public.reactions WHERE target_id='f0928c00-3000-4000-8000-000000000001';
INSERT INTO public.reactions(target_type,target_id,user_id,reaction)
  SELECT 'post','f0928c00-3000-4000-8000-000000000001',id,'love' FROM auth.users WHERE id::text LIKE 'f0928c00-%';

DO $test$ BEGIN
  IF (SELECT array_agg(object_type||':'||actor_id::text||':'||coalesce(content::jsonb->>'parentId','') ORDER BY object_type)
      FROM public.notifications WHERE type='like' AND recipient_id='f0928c00-1000-4000-8000-000000000001') IS DISTINCT FROM ARRAY[
    'post:f0928c00-1000-4000-8000-000000000002:',
    'reply:f0928c00-1000-4000-8000-000000000002:f0928c00-3000-4000-8000-000000000001'] THEN
    RAISE EXCEPTION 'A reaction must notify the author exactly once, and never from themselves or a blocked account';
  END IF;
  IF to_regprocedure('public.notify_post_reaction()') IS NOT NULL THEN RAISE EXCEPTION 'The broken reaction trigger is still there'; END IF;
END $test$;
UPDATE public.ap_objects SET moderation_status='rejected' WHERE id='f0928c00-3000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $test$ BEGIN
  IF EXISTS(SELECT 1 FROM public.reactions WHERE target_type='reply' AND target_id='f0928c00-3000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'Reactions to a hidden reply are readable'; END IF;
END $test$;
RESET ROLE;

-- Message reactions: both people see them, the sender hears about it once, and outsiders can neither see nor react.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('f0928c00-1000-4000-8000-000000000004','like-outsider@example.invalid',now(),'{"preferred_username":"like_outsider"}');
INSERT INTO auth.sessions(id,user_id) VALUES
('f0928c00-2000-4000-8000-000000000004','f0928c00-1000-4000-8000-000000000004');
SET LOCAL session_replication_role = replica; -- the envelope checks are tested elsewhere
INSERT INTO public.messages(id,sender_id,recipient_id,content) VALUES
('f0928c00-4000-4000-8000-000000000001','f0928c00-1000-4000-8000-000000000001','f0928c00-1000-4000-8000-000000000002','Synthetic');
SET LOCAL session_replication_role = origin;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0928c00-1000-4000-8000-000000000002","session_id":"f0928c00-2000-4000-8000-000000000002","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
INSERT INTO public.reactions(target_type,target_id,user_id,reaction) VALUES('message','f0928c00-4000-4000-8000-000000000001',auth.uid(),'love');
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0928c00-1000-4000-8000-000000000001","session_id":"f0928c00-2000-4000-8000-000000000001","aal":"aal1"}',true);
DO $test$ BEGIN
  IF (SELECT count(*) FROM public.reactions WHERE target_type='message')<>1 THEN RAISE EXCEPTION 'The sender cannot see the reaction to their message'; END IF;
  IF (SELECT count(*) FROM public.notifications WHERE type='message_reaction' AND actor_id='f0928c00-1000-4000-8000-000000000002')<>1 THEN
    RAISE EXCEPTION 'The sender was not told about the reaction'; END IF;
END $test$;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0928c00-1000-4000-8000-000000000004","session_id":"f0928c00-2000-4000-8000-000000000004","aal":"aal1"}',true);
DO $test$ DECLARE target text; BEGIN
  IF EXISTS(SELECT 1 FROM public.reactions WHERE target_type='message') THEN RAISE EXCEPTION 'An outsider sees a private reaction'; END IF;
  FOREACH target IN ARRAY ARRAY['message:f0928c00-4000-4000-8000-000000000001','reply:f0928c00-3000-4000-8000-000000000002'] LOOP
    BEGIN
      INSERT INTO public.reactions(target_type,target_id,user_id,reaction) VALUES(split_part(target,':',1),split_part(target,':',2)::uuid,auth.uid(),'love');
      RAISE EXCEPTION 'Reacted to something invisible: %',target;
    EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $test$;

-- Work history: other members see it through the view, as far as its owner allows.
RESET ROLE;
INSERT INTO public.experiences(user_id,title,company) VALUES('f0928c00-1000-4000-8000-000000000001','Synthetic title','Synthetic company');
SET LOCAL ROLE authenticated;
DO $test$ BEGIN
  IF (SELECT count(*) FROM public.public_experiences WHERE user_id='f0928c00-1000-4000-8000-000000000001')<>1 THEN RAISE EXCEPTION 'Public work history is hidden'; END IF;
END $test$;
RESET ROLE;
INSERT INTO public.profile_section_visibility(user_id,section,visibility) VALUES('f0928c00-1000-4000-8000-000000000001','experience','connections');
SET LOCAL ROLE authenticated;
DO $test$ BEGIN
  IF EXISTS(SELECT 1 FROM public.public_experiences WHERE user_id='f0928c00-1000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Work history for connections only is visible to others'; END IF;
END $test$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: reactions notify the author once, not themselves and not across a block' AS like_notifications;
