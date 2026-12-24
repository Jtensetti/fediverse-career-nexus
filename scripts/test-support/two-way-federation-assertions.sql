-- Local/disposable database regression only. Never run against a hosted project.
DO $guard$ BEGIN
  IF current_database() NOT LIKE 'nolto_fresh_%'
    AND coalesce(current_setting('nolto.fresh_install_guard',true),'')<>'isolated-ci' THEN
    RAISE EXCEPTION 'Two-way federation regression requires an isolated database';
  END IF;
END $guard$;
BEGIN;
CREATE FUNCTION pg_temp.must(ok boolean, what text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', what; END IF; END $$;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('f0140000-1000-4000-8000-000000000001','two-way-ann@example.invalid',now(),'{"preferred_username":"tw_ann"}'),
('f0140000-1000-4000-8000-000000000002','two-way-ben@example.invalid',now(),'{"preferred_username":"tw_ben"}');
SELECT public.ensure_local_actor(id,'-----BEGIN PRIVATE KEY-----x','-----BEGIN PUBLIC KEY-----x',true) FROM auth.users WHERE id::text LIKE 'f0140000-%';
INSERT INTO auth.sessions(id,user_id) VALUES
('f0140000-2000-4000-8000-000000000001','f0140000-1000-4000-8000-000000000001'),
('f0140000-2000-4000-8000-000000000002','f0140000-1000-4000-8000-000000000002');
INSERT INTO public.actors(id,preferred_username,is_remote,remote_actor_url,status) VALUES
('f0140000-3000-4000-8000-000000000001','did:plc:x',true,'https://bsky.brid.gy/ap/did:plc:x','active'),
('f0140000-3000-4000-8000-000000000002','eve',true,'https://evil.example.com/users/eve','active');

-- The profile a server publishes: names and https addresses only, whatever shape or size it sends.
INSERT INTO public.remote_actors_cache(actor_url,actor_data,expires_at) VALUES
('https://bsky.brid.gy/ap/did:plc:x','{"preferredUsername":"cleo.example.com","name":"Cleo","icon":[{"type":"Image","url":"https://img.example.com/a.jpg"}],"url":["https://bsky.brid.gy/r/x",{"href":"did:plc:x"}],"publicKey":{"publicKeyPem":"stored-key"}}',now()-interval '1 day'),
('https://evil.example.com/users/eve',('{"preferredUsername":"<b>@x","name":"","icon":{"url":"javascript:alert(1)"},"image":'||repeat('[',5000)||repeat(']',5000)||'}')::jsonb,now()-interval '1 day'),
('https://old.example.com/users/gone','{"preferredUsername":"gone"}',now()-interval '1 day');
SELECT pg_temp.must((SELECT (username,host,name,avatar_url,profile_url)::text FROM public.remote_accounts(ARRAY['https://bsky.brid.gy/ap/did:plc:x']))
  ='(cleo.example.com,bsky.brid.gy,Cleo,https://img.example.com/a.jpg,https://bsky.brid.gy/r/x)','a bridged profile is read whatever shape its links have');
SELECT pg_temp.must((SELECT username='eve' AND name='eve' AND avatar_url IS NULL AND header_url IS NULL AND profile_url=actor_url
  FROM public.remote_accounts(ARRAY['https://evil.example.com/users/eve','http://plain.example.com/x','not an address'])),'hostile profile fields are dropped');
SELECT pg_temp.must((SELECT preferred_username FROM public.actors WHERE id='f0140000-3000-4000-8000-000000000001')='cleo.example.com','the local row takes the account''s real name');
SELECT pg_temp.must(public.find_remote_account('CLEO.example.com','bsky.brid.gy')='https://bsky.brid.gy/ap/did:plc:x','an account is found by its handle');
SELECT pg_temp.must(public.cleanup_expired_actor_cache()=1,'unused profiles are cleared');
SELECT pg_temp.must((SELECT count(*) FROM public.remote_actors_cache)=2,'profiles that something refers to stay');

INSERT INTO public.ap_objects(id,type,content,attributed_to,published_at) SELECT 'f0140000-4000-4000-8000-000000000001','Note',
  '{"type":"Note","content":"Ann writes to @cleo.example.com@bsky.brid.gy","to":["https://www.w3.org/ns/activitystreams#Public"]}',id,now()
  FROM public.actors WHERE preferred_username='tw_ann';
INSERT INTO public.ap_objects(id,type,remote_object_id,content,attributed_to) VALUES
('f0140000-4000-4000-8000-000000000002','Note','https://bsky.brid.gy/convert/ap/at://x/1','{"type":"Note","content":"A reply","inReplyTo":"https://nolto.social/functions/v1/objects/f0140000-4000-4000-8000-000000000001","to":["https://www.w3.org/ns/activitystreams#Public"],"tag":[{"type":"Mention","href":"https://nolto.social/functions/v1/actor/tw_ann"},{"type":"Mention","href":"https://nolto.social/functions/v1/actor/tw_ben"}]}','f0140000-3000-4000-8000-000000000001');
INSERT INTO public.federation_reply_links VALUES('f0140000-4000-4000-8000-000000000002','f0140000-4000-4000-8000-000000000001','f0140000-4000-4000-8000-000000000001');

-- Notices, each once.
INSERT INTO public.actor_followers(local_actor_id,follower_actor_url,status) SELECT id,u,'accepted' FROM public.actors,
  unnest(ARRAY['https://bsky.brid.gy/ap/did:plc:x','https://bsky.brid.gy/bsky.brid.gy']) u WHERE preferred_username='tw_ann';
SET LOCAL ROLE service_role;
DO $$ DECLARE ann uuid := (SELECT id FROM public.actors WHERE preferred_username='tw_ann'); cleo text := 'https://bsky.brid.gy/ap/did:plc:x'; BEGIN
  FOR n IN 1..2 LOOP
    PERFORM public.notify_remote(cleo,'follow',NULL,ann);
    PERFORM public.notify_remote('https://bsky.brid.gy/bsky.brid.gy','follow',NULL,ann);
    PERFORM public.notify_remote(cleo,'like','f0140000-4000-4000-8000-000000000001');
    PERFORM public.notify_remote(cleo,'boost','f0140000-4000-4000-8000-000000000001');
    PERFORM public.notify_remote(cleo,'create','f0140000-4000-4000-8000-000000000002');
  END LOOP;
END $$;
RESET ROLE;
SELECT pg_temp.must((SELECT string_agg(type||':'||object_type,',' ORDER BY type) FROM public.notifications WHERE recipient_id='f0140000-1000-4000-8000-000000000001')
  ='boost:post,follow:profile,like:post,reply:reply','one notice each, a reply that also mentions is a reply, the bridge itself is not news');
SELECT pg_temp.must((SELECT type||' '||(content::jsonb->'remote'->>'acct')||' '||(content::jsonb->>'parentId') FROM public.notifications WHERE recipient_id='f0140000-1000-4000-8000-000000000002')
  ='mention cleo.example.com@bsky.brid.gy f0140000-4000-4000-8000-000000000001','a mention names the remote person and leads to the thread');

-- Reposts from both sides.
INSERT INTO public.ap_objects(id,type,remote_object_id,content,attributed_to) VALUES
('f0140000-4000-4000-8000-000000000003','Announce','https://bsky.brid.gy/repost/1','{"type":"Announce","object":{"id":"f0140000-4000-4000-8000-000000000001"},"to":["https://www.w3.org/ns/activitystreams#Public"]}','f0140000-3000-4000-8000-000000000001'),
('f0140000-4000-4000-8000-000000000004','Announce','https://bsky.brid.gy/repost/2','{"type":"Announce","object":"https://elsewhere.example.com/1","to":["https://www.w3.org/ns/activitystreams#Public"]}','f0140000-3000-4000-8000-000000000001');
DELETE FROM public.federation_queue_partitioned;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0140000-1000-4000-8000-000000000002","session_id":"f0140000-2000-4000-8000-000000000002","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
INSERT INTO public.ap_objects(id,type,content,attributed_to) SELECT v.id::uuid,'Announce',v.body::jsonb,a.id FROM public.public_actors a,(VALUES
  ('f0140000-4000-4000-8000-000000000005','{"type":"Announce","object":{"id":"f0140000-4000-4000-8000-000000000001"},"to":["https://www.w3.org/ns/activitystreams#Public"]}'),
  ('f0140000-4000-4000-8000-000000000006','{"type":"Announce","content":"Secret words for @eve@evil.example.com","object":{"id":"f0140000-4000-4000-8000-000000000002"},"to":["https://www.w3.org/ns/activitystreams#Public"]}')) v(id,body)
  WHERE a.preferred_username='tw_ben';
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims','',true);
SELECT pg_temp.must((SELECT boost_count FROM public.get_batch_boost_counts(ARRAY['f0140000-4000-4000-8000-000000000001']::uuid[]))=2,'reposts from both sides are counted and unknown addresses are no error');
SELECT pg_temp.must((SELECT string_agg(right(id::text,1),'' ORDER BY id) FROM public.federated_feed WHERE id::text LIKE 'f0140000-%')='1356','a repost of something nobody can read is left out');
SELECT pg_temp.must((SELECT fullname||' '||avatar_url FROM public.mastodon_accounts WHERE actor_id='f0140000-3000-4000-8000-000000000001')='Cleo https://img.example.com/a.jpg','apps see the remote name and picture');
SELECT pg_temp.must((SELECT string_agg(username||total,',') FROM public.remote_connections('f0140000-1000-4000-8000-000000000001',true))='cleo.example.com1','remote followers are listed without the bridge');
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['SELECT public.notify_remote(''https://x.example.com/a'',''like'',NULL)','SELECT public.forget_remote_actor(''https://x.example.com/a'')',
    'SELECT public.cleanup_expired_actor_cache()','SELECT * FROM public.remote_blocks'] LOOP
    BEGIN EXECUTE f; RAISE EXCEPTION 'FAILED: a visitor may run %', f; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END LOOP;
END $$;
RESET ROLE;
SELECT pg_temp.must((SELECT count(*) FROM public.federation_queue_partitioned WHERE activity->>'type'='Create' AND activity->'snapshot'->>'type'='Announce')=2,'members'' reposts are sent to other servers');
SELECT pg_temp.must((SELECT count(*) FROM public.federation_public_objects WHERE type='Announce')=2,'other servers can read members'' reposts');
UPDATE public.ap_objects SET deleted_at=now() WHERE id='f0140000-4000-4000-8000-000000000006';
SELECT pg_temp.must((SELECT activity::text LIKE '%@eve@evil.example.com%' AND activity::text NOT LIKE '%Secret%'
  AND activity->'snapshot'->'content'->'object'->>'id'='f0140000-4000-4000-8000-000000000002'
  FROM public.federation_queue_partitioned WHERE activity->>'type'='Delete'),'a deletion keeps the addresses and drops the text');

-- A member's block hides the account for that member only; nobody else learns of it.
INSERT INTO public.remote_blocks(user_id,actor_url,activity_id) VALUES('f0140000-1000-4000-8000-000000000002','https://bsky.brid.gy/ap/did:plc:x','https://nolto.social/block/1');
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0140000-1000-4000-8000-000000000002","session_id":"f0140000-2000-4000-8000-000000000002","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.must((SELECT string_agg(right(id::text,1),'' ORDER BY id) FROM public.get_member_feed('federated',100,0) WHERE id::text LIKE 'f0140000-%')='15','blocked accounts leave the member''s feed');
SELECT pg_temp.must((SELECT count(*) FROM public.get_post_replies('f0140000-4000-4000-8000-000000000001'))=0,'and the threads the member reads');
SELECT pg_temp.must((SELECT count(*) FROM public.remote_blocks)=1,'members see their own blocks');
DO $$ BEGIN
  BEGIN INSERT INTO public.remote_blocks(user_id,actor_url,activity_id) VALUES(auth.uid(),'https://a.example.com/b','x');
    RAISE EXCEPTION 'FAILED: a block must go through the server so the other side hears of it'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0140000-1000-4000-8000-000000000001","session_id":"f0140000-2000-4000-8000-000000000001","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.must((SELECT count(*) FROM public.remote_blocks)=0 AND (SELECT count(*) FROM public.get_post_replies('f0140000-4000-4000-8000-000000000001'))=1,'others are not affected');
RESET ROLE;
INSERT INTO public.blocked_domains(host,status,reason) VALUES('bsky.brid.gy','blocked','test');
SET LOCAL ROLE anon;
SELECT pg_temp.must((SELECT count(*) FROM public.federated_feed WHERE id='f0140000-4000-4000-8000-000000000003')=0,'a server blocked by moderators disappears from the feed');
RESET ROLE;
SELECT pg_temp.must((public.assess_public_text(public.moderation_object_text('{"type":"Announce","content":"my words","object":{"content":"theirs"}}'))) IS NOT NULL
  AND public.moderation_object_text('{"type":"Announce","content":"my words","object":{"content":"theirs"}}') ~ 'my words[[:space:]]+theirs','a repost''s own comment is reviewed too');

SELECT public.forget_remote_actor('https://bsky.brid.gy/ap/did:plc:x');
SELECT pg_temp.must(NOT EXISTS(SELECT 1 FROM public.actors WHERE remote_actor_url='https://bsky.brid.gy/ap/did:plc:x')
  AND NOT EXISTS(SELECT 1 FROM public.ap_objects WHERE remote_object_id LIKE 'https://bsky.brid.gy/%')
  AND NOT EXISTS(SELECT 1 FROM public.notifications WHERE content LIKE '%did:plc:x%')
  AND NOT EXISTS(SELECT 1 FROM public.actor_followers WHERE follower_actor_url='https://bsky.brid.gy/ap/did:plc:x'),'a deleted remote account leaves nothing behind');
-- Polls: a vote from elsewhere counts once and only while the poll is open; a member's vote elsewhere is sent once.
INSERT INTO public.ap_objects(id,type,remote_object_id,content,attributed_to) SELECT 'f0140000-4000-4000-8000-000000000011','Create',NULL,
  jsonb_build_object('type','Create','object',jsonb_build_object('type','Question','content','Tea?','endTime',now()+interval '1 day','oneOf','[{"name":"Yes"},{"name":"No"}]'::jsonb,'to',jsonb_build_array('https://www.w3.org/ns/activitystreams#Public'))),id
  FROM public.actors WHERE preferred_username='tw_ann';
INSERT INTO public.ap_objects(id,type,remote_object_id,content,attributed_to) VALUES('f0140000-4000-4000-8000-000000000012','Question','https://evil.example.com/polls/1',
  '{"type":"Question","content":"Coffee?","to":["https://www.w3.org/ns/activitystreams#Public"],"votersCount":7,"anyOf":[{"name":"A","replies":{"totalItems":5}},{"name":"B","replies":{"totalItems":"many"}},{"name":"C","replies":{"totalItems":-3}},{"name":"D"},{"name":"E"}]}','f0140000-3000-4000-8000-000000000002');
SET LOCAL ROLE service_role;
SELECT pg_temp.must(public.record_remote_vote('f0140000-4000-4000-8000-000000000011','https://evil.example.com/users/eve','No'),'a vote from elsewhere counts');
SELECT pg_temp.must(NOT public.record_remote_vote('f0140000-4000-4000-8000-000000000011','https://evil.example.com/users/eve','Yes'),'but one person has one vote');
SELECT pg_temp.must(NOT public.record_remote_vote('f0140000-4000-4000-8000-000000000011','https://evil.example.com/users/bob','Maybe'),'and only for an option that exists');
SELECT pg_temp.must(NOT public.record_remote_vote('f0140000-4000-4000-8000-000000000012','https://evil.example.com/users/bob','A'),'polls elsewhere are counted elsewhere');
RESET ROLE;
SELECT set_config('request.jwt.claims','{"role":"authenticated","sub":"f0140000-1000-4000-8000-000000000002","session_id":"f0140000-2000-4000-8000-000000000002","aal":"aal1"}',true);
SET LOCAL ROLE authenticated;
SELECT public.set_poll_votes('f0140000-4000-4000-8000-000000000011',ARRAY[1]);
SELECT public.set_poll_votes('f0140000-4000-4000-8000-000000000012',ARRAY[0,1,2,3,4]);
SELECT pg_temp.must((SELECT string_agg(vote_count||'/'||voters_count,' ' ORDER BY option_index) FROM public.get_poll_results('f0140000-4000-4000-8000-000000000011'))='0/2 2/2','both networks'' votes are added up');
SELECT pg_temp.must((SELECT string_agg(vote_count||'/'||voters_count,' ' ORDER BY option_index) FROM public.get_poll_results('f0140000-4000-4000-8000-000000000012'))='5/7 1/7 1/7 1/7 1/7','the author''s server has the count');
DO $$ BEGIN
  BEGIN PERFORM public.set_poll_votes('f0140000-4000-4000-8000-000000000012',ARRAY[0]);
    RAISE EXCEPTION 'FAILED: a sent vote cannot be changed'; EXCEPTION WHEN check_violation THEN NULL; END;
  BEGIN PERFORM 1 FROM public.remote_poll_votes;
    RAISE EXCEPTION 'FAILED: nobody may see who voted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT pg_temp.must((SELECT string_agg(activity->'snapshot'->>'option','' ORDER BY activity->'snapshot'->>'option') FROM public.federation_queue_partitioned WHERE activity->>'interaction'='vote'
  AND activity->'snapshot'->>'poll'='https://evil.example.com/polls/1' AND activity->'snapshot'->>'author'='https://evil.example.com/users/eve')='ABCDE','each chosen option is sent to the author''s server');
UPDATE public.ap_objects SET content=jsonb_set(content,'{object,endTime}',to_jsonb(now()-interval '1 minute')) WHERE id='f0140000-4000-4000-8000-000000000011';
SELECT pg_temp.must(NOT public.record_remote_vote('f0140000-4000-4000-8000-000000000011','https://evil.example.com/users/bob','Yes'),'a closed poll takes no votes');
SELECT public.forget_remote_actor('https://evil.example.com/users/eve');
SELECT pg_temp.must(NOT EXISTS(SELECT 1 FROM public.remote_poll_votes),'a deleted account takes its votes along');
ROLLBACK;
SELECT 'PASS: two-way federation' AS two_way_federation;
