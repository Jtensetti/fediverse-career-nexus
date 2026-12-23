-- Disposable database only. No live cases, accounts or email delivery.
BEGIN;
CREATE FUNCTION public.dsa_raises(p_sql text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN EXECUTE p_sql; RETURN false; EXCEPTION WHEN OTHERS THEN RETURN true; END $$;
GRANT EXECUTE ON FUNCTION public.dsa_raises(text) TO anon, authenticated;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('e1000000-0000-4000-8000-000000000001','dsa-mod-one@example.invalid',now(),'{"preferred_username":"dsa_mod_one"}'),
('e1000000-0000-4000-8000-000000000002','dsa-mod-two@example.invalid',now(),'{"preferred_username":"dsa_mod_two"}'),
('e1000000-0000-4000-8000-000000000003','dsa-lead@example.invalid',now(),'{"preferred_username":"dsa_lead"}'),
('e1000000-0000-4000-8000-000000000004','dsa-reporter@example.invalid',now(),'{"preferred_username":"dsa_reporter"}'),
('e1000000-0000-4000-8000-000000000005','dsa-affected@example.invalid',now(),'{"preferred_username":"dsa_affected"}');
INSERT INTO auth.sessions(id,user_id) SELECT ('e2' || substr(id::text,3))::uuid, id FROM auth.users WHERE id::text LIKE 'e1000000-%';
INSERT INTO public.user_roles(user_id,role) VALUES
('e1000000-0000-4000-8000-000000000001','moderator'),('e1000000-0000-4000-8000-000000000002','moderator'),('e1000000-0000-4000-8000-000000000003','admin');

-- Visitors and members cannot touch the tables or the backend-only functions.
SELECT public.test_assert(NOT has_table_privilege('anon','public.dsa_cases','SELECT') AND NOT has_table_privilege('authenticated','public.dsa_cases','SELECT,INSERT,UPDATE,DELETE')
  AND NOT has_table_privilege('authenticated','public.dsa_outbox','SELECT') AND NOT has_table_privilege('authenticated','public.dsa_access_tokens','SELECT')
  AND NOT has_table_privilege('authenticated','public.dsa_orders','SELECT') AND NOT has_table_privilege('authenticated','public.dsa_events','SELECT,INSERT'),'case tables are closed to visitors and members');
SELECT public.test_assert(NOT has_function_privilege('anon','public.dsa_submit_notice(jsonb,jsonb)','EXECUTE') AND NOT has_function_privilege('authenticated','public.dsa_submit_notice(jsonb,jsonb)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.dsa_token_case(text)','EXECUTE') AND NOT has_function_privilege('authenticated','public.dsa_claim_outbox(integer)','EXECUTE')
  AND NOT has_function_privilege('authenticated','public.dsa_party_view(uuid,text)','EXECUTE') AND NOT has_function_privilege('authenticated','public.dsa_file_appeal(uuid,text,text)','EXECUTE')
  AND NOT has_function_privilege('anon','public.dsa_my_cases()','EXECUTE') AND NOT has_function_privilege('anon','public.dsa_staff_queue(boolean)','EXECUTE'),'intake, links, mail and internal helpers are backend-only');

-- A signed-in report opens a case.
SET test.role='authenticated'; SET test.uid='e1000000-0000-4000-8000-000000000004';
SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
INSERT INTO public.content_reports(reporter_id,content_type,content_id,reason,details) VALUES
('e1000000-0000-4000-8000-000000000004','user','e1000000-0000-4000-8000-000000000005','harassment','Private reporter words');
SELECT public.test_assert(jsonb_array_length(public.dsa_my_cases())=1 AND public.dsa_my_cases()->0->>'party'='reporter','the reporter sees the new case');
SELECT public.test_assert(public.dsa_raises('SELECT public.dsa_staff_queue()') AND public.dsa_raises('SELECT public.dsa_orders()') AND public.dsa_raises($$SELECT public.dsa_transparency(now()-interval '1 year',now())$$),'a member cannot open staff views');
RESET ROLE;
CREATE TEMP TABLE k AS SELECT id FROM public.dsa_cases WHERE source='member_report';
GRANT SELECT ON k TO authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.dsa_cases c WHERE c.affected_user_id='e1000000-0000-4000-8000-000000000005' AND c.public_ref ~ '^NOLTO(-[0-9A-F]{6}){4}$')=1,'the case has a random reference and the reported account as affected person');
SELECT public.test_assert((SELECT count(*) FROM public.notifications WHERE recipient_id='e1000000-0000-4000-8000-000000000004' AND type='dsa_case')=1,'the reporter gets an in-app receipt');
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='operator_case' AND recipient_email IS NULL)=1,'the operator alert is queued without reporter details');

SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(jsonb_array_length(public.dsa_my_cases())=0,'the reported person sees nothing before a decision');
RESET ROLE;

-- First decision.
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(jsonb_array_length(public.dsa_staff_queue())=1,'staff see the case in the queue');
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM k))->'case'->'reporter')='null'::jsonb AND public.dsa_staff_case((SELECT id FROM k))->'case'->>'reporter_kind'='member','a moderator does not see who reported');
SELECT public.dsa_staff_triage((SELECT id FROM k),'{"priority":"high","assignee":"dsa_mod_one","note":"Looked at the profile"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_triage((SELECT id FROM k),'{"assignee":"dsa_reporter"}')$$),'a case is not assigned to a non-staff member');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules"}')$$),'a measure without basis and scope is refused');
SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","basis":"rules","basis_reference":"Code of conduct, harassment","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules on harassment","reporter_note":"We suspended the account","scope":"Whole account on Nolto","duration":"30 days"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"none","facts":"Repeated insults in posts","explanation":"Second attempt at a first decision"}')$$),'a decided case is not decided twice');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Marked as done without doing it"}')$$),'a suspension is not recorded as done while the account is not suspended');
RESET ROLE;
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='decision')=2 AND (SELECT count(*) FROM public.notifications WHERE type='dsa_case' AND recipient_id='e1000000-0000-4000-8000-000000000005')=1,'reporter and affected person each get their own decision notice');
SELECT public.test_assert((SELECT status FROM public.content_reports WHERE reporter_id='e1000000-0000-4000-8000-000000000004')='resolved','the member report is closed with the decision');
INSERT INTO public.user_bans(id,user_id,banned_by,reason) VALUES ('e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000001','DSA test');
SET ROLE authenticated;
SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Suspended through the ban dialog"}');
RESET ROLE;

-- The affected person is now suspended and cannot sign in: the emailed link still opens the reasons, not the report.
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises('SELECT public.dsa_my_cases()'),'a suspended member has no signed-in case view');
RESET ROLE;
SELECT public.dsa_issue_token((SELECT o.id FROM public.dsa_outbox o WHERE o.template='decision' AND o.party='affected'), repeat('c',64));
SELECT public.test_assert(public.dsa_token_case(repeat('c',64))->>'party'='affected' AND public.dsa_token_case(repeat('c',64))->'decisions'->0->>'facts'='Repeated insults in posts'
  AND public.dsa_token_case(repeat('c',64))::text NOT LIKE '%Private reporter words%' AND public.dsa_token_case(repeat('c',64))::text NOT LIKE '%dsa_reporter%' AND public.dsa_token_case(repeat('c',64))::text NOT LIKE '%000000000004%','the affected person sees the reasons but neither the report text nor the reporter');
SELECT public.test_assert((public.dsa_token_appeal(repeat('c',64),'The posts were quotes, please look again')->>'review_blocked')='false','a suspended person can ask for a review through the link');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_token_appeal(repeat('c',64),'The posts were quotes, please look again')$$),'the same review is not requested twice');
SET test.uid='e1000000-0000-4000-8000-000000000004'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_my_appeal((SELECT id FROM k),'affected','I am not the affected person here')$$),'a party cannot act as the other party');
RESET ROLE;
SET test.uid='e1000000-0000-4000-8000-000000000004'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_my_cases()->0->'decisions'->0->>'explanation'='We suspended the account' AND public.dsa_my_cases()->0->'decisions'->0->'facts'='null'::jsonb,'the reporter sees the note written for them, not the statement of reasons');
RESET ROLE;

-- Review by someone else.
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"upheld","facts":"Repeated insults in posts","explanation":"I agree with myself entirely"}')$$),'the first decider cannot review the own decision');
RESET ROLE;
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"reversed","measure":"account_suspended","facts":"The posts were quotations","explanation":"Quoting is not harassment here"}')$$),'a changed decision needs a different measure');
SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"reversed","measure":"none","facts":"The posts were quotations","explanation":"Quoting is not harassment here","reporter_note":"The suspension was lifted after review"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->1->>'id')::uuid,'{"note":"Said to be restored already"}')$$),'a reversal is not recorded as restored while the suspension is still active');
RESET ROLE;
SELECT public.test_assert((SELECT implementation FROM public.dsa_decisions WHERE level=2)='pending_manual','the reversal waits for the manual restoration');
UPDATE public.user_bans SET revoked_at=now(), revoked_by='e1000000-0000-4000-8000-000000000002' WHERE id='e3000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->1->>'id')::uuid,'{"note":"Suspension lifted in the ban list"}');
RESET ROLE;
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='implemented' AND party='affected')=1,'the affected person is told when the restoration is done');

-- Second review: an administrator who has not decided before.
SET test.uid='e1000000-0000-4000-8000-000000000004'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.dsa_my_appeal((SELECT id FROM k),'reporter','The insults were not quotations at all');
RESET ROLE;
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"upheld","facts":"The posts were quotations","explanation":"Trying a second review as first decider"}')$$),'an earlier decider cannot do the second review');
RESET ROLE;
INSERT INTO public.user_roles(user_id,role) VALUES ('e1000000-0000-4000-8000-000000000004','moderator');
SET test.uid='e1000000-0000-4000-8000-000000000004'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"upheld","facts":"The posts were quotations","explanation":"A party deciding the own case"}')$$),'a party who is also staff cannot decide the own case');
RESET ROLE;
DELETE FROM public.user_roles WHERE user_id='e1000000-0000-4000-8000-000000000004';
SET test.uid='e1000000-0000-4000-8000-000000000003'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000003","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM k))->'case'->'reporter'->>'username')='dsa_reporter','the administrator can see who reported');
SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"upheld","facts":"The posts were quotations","explanation":"The first review was correct"}');
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM k))->'decisions'->2->>'implementation')='not_required','an upheld review changes nothing to carry out');
-- Authority orders.
SELECT public.dsa_order_create('{"article":"10","authority_name":"Test authority","authority_country":"SE","legal_basis":"Test act, section 1","scope":"Subscriber details for one account","target_username":"dsa_affected"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_order_action((public.dsa_orders()->0->>'id')::uuid,'respond','{"effect_given":"full","note":"Answered without checking"}')$$),'an unverified order cannot be answered');
SELECT public.dsa_order_action((public.dsa_orders()->0->>'id')::uuid,'verify','{"note":"Called the authority switchboard"}');
SELECT public.dsa_order_action((public.dsa_orders()->0->>'id')::uuid,'delay_disclosure',jsonb_build_object('until',now()+interval '30 days','note','Ongoing investigation'));
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_order_action((public.dsa_orders()->0->>'id')::uuid,'inform_user','{"note":"Told the person by email"}')$$),'the person is not informed while the authority asks for delay');
SELECT public.dsa_order_action((public.dsa_orders()->0->>'id')::uuid,'respond','{"effect_given":"partial","note":"Sent the registered email only"}');
SELECT public.test_assert((public.dsa_orders()->0->>'status')='responded' AND jsonb_array_length(public.dsa_orders()->0->'events')=4 AND (public.dsa_orders()->0->>'public_ref') LIKE 'ORDER-%','the order keeps its own trail');
RESET ROLE;
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises('SELECT public.dsa_orders()'),'a moderator cannot open authority orders');
RESET ROLE;
SET test.uid='e1000000-0000-4000-8000-000000000004'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000004","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_my_appeal((SELECT id FROM k),'reporter','One more review after the last one')$$),'there is no fourth internal step');
RESET ROLE;
SELECT public.test_assert(public.dsa_raises($$UPDATE public.dsa_events SET kind='edited'$$) AND public.dsa_raises('DELETE FROM public.dsa_events'),'the trail cannot be edited or deleted');

-- No-login notice, links, staffing and mail.
SET test.uid=''; SET test.jwt='{}'; SET test.role='service_role';
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_submit_notice('{"url":"https://nolto.social/post/1","explanation":"Illegal because of a threat","good_faith":true}','[]')$$),'a notice without name and email is refused unless the exemption applies');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_submit_notice('{"url":"https://nolto.social/post/1","explanation":"Illegal because of a threat","name":"N","email":"n@example.invalid"}','[]')$$),'a notice without the good-faith statement is refused');
SELECT public.test_assert((public.dsa_submit_notice('{"url":"https://nolto.social/post/1","explanation":"Illegal because of a threat","name":"Nora Notice","email":"Nora@Example.invalid","good_faith":true,"language":"en"}','[{"key":"ip","limit":1}]')->>'ref') LIKE 'NOLTO-%','a complete notice is accepted');
SELECT public.test_assert((public.dsa_submit_notice('{"url":"https://nolto.social/post/2","explanation":"Illegal because of a threat","name":"Nora Notice","email":"nora@example.invalid","good_faith":true}','[{"key":"ip","limit":1}]')->>'error')='rate_limited','the second notice from the same source is limited');
SELECT public.test_assert((public.dsa_submit_notice('{"url":"https://nolto.social/post/3","explanation":"Child sexual abuse material","identity_withheld":true,"name":"Should Vanish","email":"vanish@example.invalid","good_faith":true}','[]')->>'receipt_email')='false','the exemption notice is accepted without contact details');
SELECT public.test_assert((SELECT count(*) FROM public.dsa_cases WHERE identity_withheld AND reporter_name IS NULL AND reporter_email IS NULL AND priority='urgent')=1
  AND (SELECT count(*) FROM public.dsa_outbox o JOIN public.dsa_cases c ON c.id=o.case_id WHERE c.identity_withheld AND o.party='reporter')=0,'contact details sent with an exemption notice are not stored and no receipt is queued');
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='receipt' AND recipient_email='nora@example.invalid')=1,'the receipt goes only to the reporter');
CREATE TEMP TABLE n AS SELECT c.id, o.id AS receipt FROM public.dsa_cases c JOIN public.dsa_outbox o ON o.case_id=c.id AND o.template='receipt';
GRANT SELECT ON n TO authenticated;
SELECT public.dsa_issue_token((SELECT receipt FROM n), repeat('a',64));
SELECT public.test_assert(public.dsa_token_case(repeat('a',64))->>'party'='reporter' AND public.dsa_token_case(repeat('b',64)) IS NULL,'only the right link opens the case');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_token_appeal(repeat('a',64),'Please review although nothing is decided')$$),'nothing can be reviewed before a decision');
DELETE FROM public.user_roles WHERE user_id <> 'e1000000-0000-4000-8000-000000000001';
SET test.role='authenticated'; SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.dsa_staff_decide((SELECT id FROM n),'{"measure":"none","facts":"The post contains no threat","explanation":"Not illegal and within the rules","reporter_note":"We found no threat in the post"}');
RESET ROLE;
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE case_id=(SELECT id FROM n) AND template='decision')=1,'a no-action decision is sent to the reporter only');
SELECT public.test_assert((public.dsa_token_appeal(repeat('a',64),'The threat is in the second paragraph')->>'review_blocked')='true','a review without an independent reviewer is reported as blocked');
SET ROLE authenticated;
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM n))->>'reviewer_available')='false' AND public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM n),'{"review_result":"upheld","facts":"The post contains no threat","explanation":"Reviewing alone because nobody else can"}')$$),'the only staff member cannot review the own decision');
RESET ROLE;
UPDATE public.dsa_access_tokens SET expires_at=now()-interval '1 minute';
SELECT public.test_assert(public.dsa_token_case(repeat('a',64)) IS NULL,'an expired link opens nothing');

SELECT public.test_assert(jsonb_array_length(public.dsa_claim_outbox(50))=(SELECT count(*) FROM public.dsa_outbox) AND jsonb_array_length(public.dsa_claim_outbox(50))=0,'a message is claimed by one run only');
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE state='sending' AND attempts=1)=(SELECT count(*) FROM public.dsa_outbox),'claimed messages are marked');
SELECT public.dsa_finish_outbox(id,'sent') FROM public.dsa_outbox WHERE template='receipt';
SELECT public.dsa_finish_outbox(id,'failed','provider') FROM public.dsa_outbox WHERE template='operator_appeal';
SELECT public.dsa_finish_outbox(id,'sent') FROM public.dsa_outbox WHERE template='receipt';
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE state='sent')=1 AND (SELECT bool_and(next_attempt_at>now()) FROM public.dsa_outbox WHERE state='failed'),'sent stays sent and a failure waits before its retry');
UPDATE public.dsa_outbox SET next_attempt_at=now()-interval '1 second' WHERE state='failed';
SELECT public.test_assert(jsonb_array_length(public.dsa_claim_outbox(50))=(SELECT count(*) FROM public.dsa_outbox WHERE template='operator_appeal'),'only failed messages are retried');

-- Statistics and retention.
SET test.role='anon'; SET ROLE anon;
SELECT public.test_assert((public.dsa_public_transparency(greatest(extract(year FROM now())::integer,2026))->>'cases')='<5' AND public.dsa_public_transparency(greatest(extract(year FROM now())::integer,2026))->'by_category'='null'::jsonb,'public statistics hide small counts and categories');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_transparency(now()-interval '1 year',now()+interval '1 day')$$),'visitors cannot read the staff statistics');
RESET ROLE;
SELECT public.test_assert((public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)->>'cases')='3' AND (public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)->'review_results'->>'reversed')='1'
  AND public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)::text NOT LIKE '%example.invalid%','staff statistics count cases and review results without personal data');
UPDATE public.dsa_cases SET created_at=now()-interval '19 months' WHERE id=(SELECT id FROM k);
UPDATE public.dsa_decisions SET created_at=now()-interval '19 months' WHERE case_id=(SELECT id FROM k);
SELECT public.test_assert(public.dsa_retention()=1,'one old case is due for erasure');
SELECT public.test_assert((SELECT reporter_user_id IS NULL AND affected_user_id IS NULL AND explanation IS NULL AND erased_at IS NOT NULL FROM public.dsa_cases WHERE id=(SELECT id FROM k))
  AND (SELECT bool_and(facts='') FROM public.dsa_decisions WHERE case_id=(SELECT id FROM k)) AND (SELECT bool_and(detail='{"erased":true}') FROM public.dsa_events WHERE case_id=(SELECT id FROM k))
  AND (SELECT count(*) FROM public.dsa_decisions WHERE case_id=(SELECT id FROM k))=3,'old cases lose their personal details and keep their outcome');
ROLLBACK;
