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
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM k))->'events'->0->'actor')='null'::jsonb,'the trail does not name the reporter to a moderator');
SELECT public.test_assert(public.dsa_raises($$UPDATE public.content_reports SET status='dismissed'$$),'a report with a case cannot be closed with the old status buttons');
SELECT public.dsa_staff_triage((SELECT id FROM k),'{"priority":"high","assignee":"dsa_mod_one","note":"Looked at the profile"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_triage((SELECT id FROM k),'{"assignee":"dsa_reporter"}')$$),'a case is not assigned to a non-staff member');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules"}')$$),'a measure without basis and scope is refused');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","basis":"rules","basis_reference":"Code of conduct, harassment","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules on harassment","reporter_note":"We suspended the account","scope":"Whole account on Nolto"}')$$),'a restriction without a duration is refused');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","basis":"rules","basis_reference":"Code of conduct, harassment","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules on harassment","reporter_note":"Done","scope":"Whole account on Nolto","duration_indefinite":true}')$$),'a decision without a real explanation to the reporter is refused');
SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"account_suspended","basis":"rules","basis_reference":"Code of conduct, harassment","facts":"Repeated insults in posts","explanation":"Breaks the conduct rules on harassment","reporter_note":"We suspended the account","scope":"Whole account on Nolto","duration_days":30}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM k),'{"measure":"none","facts":"Repeated insults in posts","explanation":"Second attempt at a first decision"}')$$),'a decided case is not decided twice');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Marked as done without doing it"}')$$),'a suspension is not recorded as done while the account is not suspended');
RESET ROLE;
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='decision')=2 AND (SELECT count(*) FROM public.notifications WHERE type='dsa_case' AND recipient_id='e1000000-0000-4000-8000-000000000005')=1,'reporter and affected person each get their own decision notice');
SELECT public.test_assert((SELECT status FROM public.content_reports WHERE reporter_id='e1000000-0000-4000-8000-000000000004')='resolved','the member report is closed with the decision');
UPDATE public.content_reports SET reviewed_by=NULL WHERE reporter_id='e1000000-0000-4000-8000-000000000004';
SELECT public.test_assert((SELECT reviewed_by IS NULL AND status='resolved' FROM public.content_reports WHERE reporter_id='e1000000-0000-4000-8000-000000000004'),'deleting the deciding account may clear its name from the report');
SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.content_reports)=0,'a moderator cannot list reports and so cannot see who reported');
RESET ROLE;
INSERT INTO public.user_bans(id,user_id,banned_by,reason) VALUES ('e3000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000001','DSA test');
SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Suspended without an end date"}')$$),'a 30-day decision is not confirmed by a suspension without end date');
RESET ROLE;
UPDATE public.user_bans SET expires_at=created_at+interval '90 days' WHERE id='e3000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Suspended for ninety days instead"}')$$),'a 30-day decision is not confirmed by a 90-day suspension');
RESET ROLE;
UPDATE public.user_bans SET expires_at=created_at+interval '30 days' WHERE id='e3000000-0000-4000-8000-000000000001';
SELECT public.test_assert((SELECT count(*) FROM public.user_bans)=1,'checking a suspension creates or changes no ban');
SET ROLE authenticated;
SELECT public.dsa_staff_implement((public.dsa_staff_case((SELECT id FROM k))->'decisions'->0->>'id')::uuid,'{"note":"Suspended through the ban dialog"}');
RESET ROLE;
SELECT public.test_assert((SELECT implementation_proof='ban_list' AND implementation_outcome='ban_active' FROM public.dsa_decisions WHERE level=1) AND (SELECT count(*) FROM public.dsa_outbox WHERE template='implemented' AND party='affected')=1,'a suspension is recorded as checked against the ban list and the person is told');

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
SELECT public.test_assert((SELECT count(*) FROM public.dsa_outbox WHERE template='implemented' AND party='affected')=2 AND (SELECT implementation_outcome FROM public.dsa_decisions WHERE level=2)='ban_lifted','the affected person is told that the suspension was lifted');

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
SELECT public.dsa_staff_decide((SELECT id FROM k),'{"review_result":"upheld","facts":"The posts were quotations","explanation":"The first review was correct","reporter_note":"The first review stands after a second look"}');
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

-- Hide and restore of a local article, confirmed by staff and carried out by the database itself.
INSERT INTO public.articles(id,user_id,title,content,published) VALUES ('e4000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000005','A title','Body of the article',true);
SET test.role='authenticated'; SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE a1 AS SELECT public.dsa_staff_open('{"explanation":"Article with text that breaks the rules","affected_username":"dsa_affected"}') id;
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM a1))->'content'->>'supported')='false','a case without a local item is not checkable');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_triage((SELECT id FROM a1),'{"content_type":"article","content_id":"e4000000-0000-4000-8000-0000000000ff"}')$$),'triage cannot point at an item that does not exist');
SELECT public.dsa_staff_triage((SELECT id FROM a1),'{"content_type":"article","content_id":"e4000000-0000-4000-8000-000000000001"}');
SELECT public.test_assert((public.dsa_staff_case((SELECT id FROM a1))->'content'->>'supported')='true' AND (public.dsa_staff_case((SELECT id FROM a1))->'content'->>'status')='published','the item and its owner are checked by the database');
SELECT public.dsa_staff_decide((SELECT id FROM a1),'{"measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The article insults a named person","explanation":"Breaks the conduct rules","scope":"This article","duration_indefinite":true}');
CREATE TEMP TABLE a1d AS SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a1) AND level=1;
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM a1d),'{"note":"I say it is hidden now","confirm_unverified":true}')$$),'a note is not accepted where the database can hide the item itself');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_apply_content((SELECT id FROM a1d),jsonb_build_object('revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')))$$),'hiding needs an explicit confirmation');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_apply_content((SELECT id FROM a1d),'{"confirm":true,"revision":"e4000000-0000-4000-8000-0000000000aa"}')$$),'hiding is refused when the item changed since staff looked');
CREATE TEMP TABLE o1 AS SELECT public.dsa_staff_apply_content((SELECT id FROM a1d),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001'))) r;
SELECT public.test_assert((SELECT r->>'outcome' FROM o1)='hidden'
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='rejected'
  AND (SELECT implementation='implemented' AND implementation_proof='system' FROM public.dsa_decisions WHERE id=(SELECT id FROM a1d)),'the confirmed action really hides the article');
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}';
SELECT public.test_assert(public.dsa_raises($$SELECT public.decide_content_review('article','e4000000-0000-4000-8000-000000000001',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001'),'appeal','Please publish it again')$$)
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='rejected','the ordinary review cannot release a hidden article');
UPDATE public.articles SET content='Edited body of the article' WHERE id='e4000000-0000-4000-8000-000000000001';
SELECT public.test_assert((SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='rejected' AND (public.dsa_content_state((SELECT id FROM a1))->>'edited_since_hidden')='true','an edit does not bring a hidden article back');
SELECT public.dsa_my_appeal((SELECT id FROM a1),'affected','The article is fair criticism, please review');
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
SELECT public.dsa_staff_decide((SELECT id FROM a1),'{"review_result":"reversed","measure":"none","facts":"The article is criticism of public work","explanation":"Within the rules after a second look"}');
CREATE TEMP TABLE a1r AS SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a1) AND level=2;
SELECT public.test_assert((SELECT implementation FROM public.dsa_decisions WHERE id=(SELECT id FROM a1r))='pending_manual' AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='rejected','a reversal alone restores nothing');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM a1r),'{"note":"Restored, trust me on this","confirm_unverified":true}')$$),'a restoration is not accepted as a note while the article is still hidden');
CREATE TEMP TABLE o2 AS SELECT public.dsa_staff_apply_content((SELECT id FROM a1r),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001'))) r;
SELECT public.test_assert((SELECT r->>'outcome' FROM o2)='restored'
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='published'
  AND (SELECT implementation_outcome FROM public.dsa_decisions WHERE id=(SELECT id FROM a1r))='restored'
  AND (SELECT count(*) FROM public.dsa_outbox WHERE decision_id=(SELECT id FROM a1r) AND template='implemented' AND party='affected')=1,'the confirmed restore really shows the article again and tells its author');

-- A decision that was never carried out is replaced by the review and can no longer be carried out.
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE a2 AS SELECT public.dsa_staff_open('{"explanation":"Same article, second matter raised","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_triage((SELECT id FROM a2),'{"content_type":"article","content_id":"e4000000-0000-4000-8000-000000000001"}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM a2),'{"measure":"visibility_restricted","basis":"rules","basis_reference":"Code of conduct","facts":"The edited article repeats the insult","explanation":"Breaks the conduct rules","scope":"This article","duration_days":7}')$$),'reduced visibility cannot be chosen for an item Nolto can only hide completely');
SELECT public.dsa_staff_decide((SELECT id FROM a2),'{"measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The edited article repeats the insult","explanation":"Breaks the conduct rules","scope":"This article","duration_days":7}');
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}';
SELECT public.dsa_my_appeal((SELECT id FROM a2),'affected','Seven days is too long for this');
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_decide((SELECT id FROM a2),'{"review_result":"partly_reversed","measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The edited article repeats the insult","explanation":"Same as before in every respect","scope":"This article","duration_days":7}')$$),'a changed decision must change the measure, scope or duration');
SELECT public.dsa_staff_decide((SELECT id FROM a2),'{"review_result":"partly_reversed","measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The edited article repeats the insult","explanation":"Three days is enough here","scope":"This article","duration_days":3}');
SELECT public.test_assert((SELECT implementation FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a2) AND level=1)='superseded' AND (SELECT implementation FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a2) AND level=2)='pending_manual','a review may change only the duration, and the unexecuted first decision is replaced');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a2) AND level=1),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')))$$)
  AND public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a2) AND level=1),'{"note":"Carrying out the old decision","confirm_unverified":true}')$$)
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='published','a replaced decision cannot be carried out');
SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a2) AND level=2),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')));
SELECT public.test_assert((SELECT ends_at BETWEEN now()+interval '2 days' AND now()+interval '4 days' FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM a2)),'the hide carries the decided period');
-- A second, unrelated case hides the same article; lifting one does not release the other.
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE a3 AS SELECT public.dsa_staff_open('{"explanation":"Same article, unlawful passage found","affected_username":"dsa_affected","kind":"illegal"}') id;
SELECT public.dsa_staff_triage((SELECT id FROM a3),'{"content_type":"article","content_id":"e4000000-0000-4000-8000-000000000001"}');
SELECT public.dsa_staff_decide((SELECT id FROM a3),'{"measure":"content_removed","basis":"law","basis_reference":"Criminal code, defamation","facts":"The article contains a defamatory passage","explanation":"Unlawful under the cited provision","scope":"This article","duration_indefinite":true}');
SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a3)),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')));
CREATE TEMP TABLE a2x AS SELECT id FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM a2);
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_end_restriction((SELECT id FROM a2x),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')))$$),'staff cannot lift a restriction before its period ends');
SELECT public.test_assert((public.dsa_expire_restrictions()->>'lifted')='0' AND (SELECT lifted_at IS NULL FROM public.dsa_content_restrictions WHERE id=(SELECT id FROM a2x)),'the hourly routine lifts nothing early');
UPDATE public.dsa_content_restrictions SET ends_at=now()-interval '1 minute' WHERE id=(SELECT id FROM a2x);
SELECT public.test_assert((SELECT bool_or((q->>'restriction_ended')::boolean) FROM jsonb_array_elements(public.dsa_staff_queue()) q WHERE q->>'id'=(SELECT id::text FROM a2)),'an ended period is visible in the staff queue until it is lifted');
SET test.uid=''; SET test.jwt='{}';
CREATE TEMP TABLE o3 AS SELECT public.dsa_expire_restrictions() r;
SELECT public.test_assert((SELECT r->>'lifted' FROM o3)='1' AND (SELECT lift_outcome='other_restriction_remains' AND lift_reason='period_ended' AND lifted_by IS NULL FROM public.dsa_content_restrictions WHERE id=(SELECT id FROM a2x))
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000001')='rejected'
  AND (SELECT count(*) FROM public.dsa_outbox WHERE template='restriction_ended' AND case_id=(SELECT id FROM a2))=1
  AND (SELECT count(*) FROM public.dsa_events WHERE case_id=(SELECT id FROM a2) AND kind='restriction_ended' AND detail->>'automatic'='true')=1,'an ended hold is lifted automatically without releasing content another case still hides, with trail and notice');
-- A post: hidden for two days, edited meanwhile, a review waiting for the restoration, then the period ends.
INSERT INTO public.actors(id,user_id,preferred_username,status) SELECT 'e5000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000005','dsa_affected','active'
  WHERE NOT EXISTS (SELECT 1 FROM public.actors WHERE user_id='e1000000-0000-4000-8000-000000000005');
INSERT INTO public.ap_objects(id,attributed_to,type,content) VALUES ('e6000000-0000-4000-8000-000000000001',(SELECT id FROM public.actors WHERE user_id='e1000000-0000-4000-8000-000000000005'),'Note','{"type":"Note","content":"A short post","to":["https://www.w3.org/ns/activitystreams#Public"]}');
INSERT INTO public.post_replies(id,post_id,user_id,content) VALUES ('e7000000-0000-4000-8000-000000000001','e6000000-0000-4000-8000-000000000001','e1000000-0000-4000-8000-000000000005','A short comment');
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE p1 AS SELECT public.dsa_staff_open('{"explanation":"Post that breaks the conduct rules","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_triage((SELECT id FROM p1),'{"content_type":"post","content_id":"e6000000-0000-4000-8000-000000000001"}');
SELECT public.dsa_staff_decide((SELECT id FROM p1),'{"measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The post insults a named person","explanation":"Breaks the conduct rules","scope":"This post","duration_days":2}');
SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM p1)),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.ap_objects WHERE id='e6000000-0000-4000-8000-000000000001')));
SELECT public.test_assert((SELECT moderation_status FROM public.ap_objects WHERE id='e6000000-0000-4000-8000-000000000001')='rejected','a post is hidden by the confirmed action');
UPDATE public.ap_objects SET content='{"type":"Note","content":"A short post, edited","to":["https://www.w3.org/ns/activitystreams#Public"]}' WHERE id='e6000000-0000-4000-8000-000000000001';
SELECT public.test_assert((SELECT moderation_status FROM public.ap_objects WHERE id='e6000000-0000-4000-8000-000000000001')='rejected','an edited post stays hidden');
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}';
SELECT public.dsa_my_appeal((SELECT id FROM p1),'affected','Two days is too much for this post');
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
SELECT public.dsa_staff_decide((SELECT id FROM p1),'{"review_result":"reversed","measure":"none","facts":"The post is blunt but not an insult","explanation":"Within the rules after a second look"}');
UPDATE public.dsa_content_restrictions SET ends_at=now()-interval '1 minute' WHERE case_id=(SELECT id FROM p1);
SET test.uid=''; SET test.jwt='{}';
CREATE TEMP TABLE o4 AS SELECT public.dsa_expire_restrictions() r;
SELECT public.test_assert((SELECT moderation_status FROM public.ap_objects WHERE id='e6000000-0000-4000-8000-000000000001')='published'
  AND (SELECT lift_outcome FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM p1))='restored'
  AND (SELECT implementation='implemented' AND implementation_proof='system' AND implementation_outcome='restored' FROM public.dsa_decisions WHERE case_id=(SELECT id FROM p1) AND level=2)
  AND (SELECT count(*) FROM public.dsa_outbox WHERE decision_id=(SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM p1) AND level=2) AND template='implemented')=1
  AND (SELECT count(*) FROM public.dsa_outbox WHERE case_id=(SELECT id FROM p1) AND template='restriction_ended')=0,'when the period ends the edited post is shown again and the waiting review is recorded as carried out, with one notice');
-- A comment: hidden for two days, deleted by its author meanwhile; a later review has nothing left to carry out.
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE c1 AS SELECT public.dsa_staff_open('{"explanation":"Comment that breaks the conduct rules","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_triage((SELECT id FROM c1),'{"content_type":"comment","content_id":"e7000000-0000-4000-8000-000000000001"}');
SELECT public.dsa_staff_decide((SELECT id FROM c1),'{"measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The comment insults a named person","explanation":"Breaks the conduct rules","scope":"This comment","duration_days":2}');
SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM c1)),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.post_replies WHERE id='e7000000-0000-4000-8000-000000000001')));
SELECT public.test_assert((SELECT moderation_status FROM public.post_replies WHERE id='e7000000-0000-4000-8000-000000000001')='rejected','a comment is hidden by the confirmed action');
UPDATE public.post_replies SET deleted_at=now() WHERE id='e7000000-0000-4000-8000-000000000001';
UPDATE public.dsa_content_restrictions SET ends_at=now()-interval '1 minute' WHERE case_id=(SELECT id FROM c1);
SET test.uid=''; SET test.jwt='{}';
CREATE TEMP TABLE o5 AS SELECT public.dsa_expire_restrictions() r;
SELECT public.test_assert((SELECT lift_outcome FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM c1))='content_deleted'
  AND (SELECT moderation_status='rejected' AND deleted_at IS NOT NULL FROM public.post_replies WHERE id='e7000000-0000-4000-8000-000000000001'),'a deleted comment is not brought back when its hold ends');
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}';
SELECT public.dsa_my_appeal((SELECT id FROM c1),'affected','The comment was a joke between friends');
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
SELECT public.dsa_staff_decide((SELECT id FROM c1),'{"review_result":"reversed","measure":"none","facts":"The comment was banter","explanation":"Within the rules after a second look"}');
SELECT public.test_assert((SELECT implementation FROM public.dsa_decisions WHERE case_id=(SELECT id FROM c1) AND level=2)='not_required','a review after the hold has ended leaves nothing waiting to be carried out');
-- If lifting fails the hold stays, the queue shows it and the trail gets one entry a day.
INSERT INTO public.articles(id,user_id,title,content,published) VALUES ('e4000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000005','Second title','Second body',true);
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
CREATE TEMP TABLE f1 AS SELECT public.dsa_staff_open('{"explanation":"Second article breaks the conduct rules","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_triage((SELECT id FROM f1),'{"content_type":"article","content_id":"e4000000-0000-4000-8000-000000000002"}');
SELECT public.dsa_staff_decide((SELECT id FROM f1),'{"measure":"content_removed","basis":"rules","basis_reference":"Code of conduct","facts":"The article insults a named person","explanation":"Breaks the conduct rules","scope":"This article","duration_days":1}');
SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM f1)),jsonb_build_object('confirm',true,'revision',(SELECT moderation_revision FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000002')));
UPDATE public.dsa_content_restrictions SET ends_at=now()-interval '1 minute' WHERE case_id=(SELECT id FROM f1);
CREATE FUNCTION public.dsa_test_block() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='e4000000-0000-4000-8000-000000000002' THEN RAISE EXCEPTION 'simulated failure'; END IF; RETURN NEW; END $$;
CREATE TRIGGER zz_dsa_test_block BEFORE UPDATE ON public.articles FOR EACH ROW EXECUTE FUNCTION public.dsa_test_block();
CREATE TEMP TABLE o6 AS SELECT public.dsa_expire_restrictions() r;
CREATE TEMP TABLE o7 AS SELECT public.dsa_expire_restrictions() r;
SELECT public.test_assert((SELECT r->>'failed' FROM o6)='1' AND (SELECT lifted_at IS NULL FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM f1))
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000002')='rejected'
  AND (SELECT count(*) FROM public.dsa_events WHERE case_id=(SELECT id FROM f1) AND kind='restriction_expiry_failed')=1
  AND (SELECT bool_or((q->>'restriction_ended')::boolean) FROM jsonb_array_elements(public.dsa_staff_queue()) q WHERE q->>'id'=(SELECT id::text FROM f1)),'a failed automatic lifting keeps the content hidden, stays in the staff queue and is logged once');
DROP TRIGGER zz_dsa_test_block ON public.articles;
CREATE TEMP TABLE o8 AS SELECT public.dsa_expire_restrictions() r;
SELECT public.test_assert((SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000002')='published','the next run lifts it once the fault is gone');
SET test.uid='e1000000-0000-4000-8000-000000000005'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000005","aal":"aal1"}';
SELECT public.dsa_my_appeal((SELECT id FROM f1),'affected','The article should never have been hidden');
SET test.uid='e1000000-0000-4000-8000-000000000002'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000002","aal":"aal1"}';
SELECT public.dsa_staff_decide((SELECT id FROM f1),'{"review_result":"upheld","facts":"The article insults a named person","explanation":"The first decision was right"}');
SELECT public.test_assert((SELECT implementation FROM public.dsa_decisions WHERE case_id=(SELECT id FROM f1) AND level=2)='not_required'
  AND (SELECT moderation_status FROM public.articles WHERE id='e4000000-0000-4000-8000-000000000002')='published','upholding a hide that has already ended hides nothing again');
SET test.uid='e1000000-0000-4000-8000-000000000001'; SET test.jwt='{"session_id":"e2000000-0000-4000-8000-000000000001","aal":"aal1"}';
-- Where the database cannot check, the record says so.
CREATE TEMP TABLE a4 AS SELECT public.dsa_staff_open('{"explanation":"Job advert with unlawful requirement","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_decide((SELECT id FROM a4),'{"measure":"content_removed","basis":"law","basis_reference":"Discrimination act","facts":"The advert excludes applicants by origin","explanation":"Unlawful under the cited provision","scope":"The job advert","duration_indefinite":true}');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_staff_apply_content((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a4)),'{"confirm":true}')$$)
  AND public.dsa_raises($$SELECT public.dsa_staff_implement((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a4)),'{"note":"Removed the advert by hand"}')$$),'an uncheckable measure needs the explicit unverified confirmation');
SELECT public.dsa_staff_implement((SELECT id FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a4)),'{"note":"Removed the advert by hand","confirm_unverified":true}');
SELECT public.test_assert((SELECT implementation_proof='manual' AND implementation_outcome IS NULL FROM public.dsa_decisions WHERE case_id=(SELECT id FROM a4)),'a hand-made measure is stored as a staff statement, not as verified');
CREATE TEMP TABLE a5 AS SELECT public.dsa_staff_open('{"explanation":"Rude profile text reported orally","affected_username":"dsa_affected"}') id;
SELECT public.dsa_staff_decide((SELECT id FROM a5),'{"measure":"warning","basis":"rules","basis_reference":"Code of conduct","facts":"The profile text is rude","explanation":"A warning is enough","scope":"Profile text"}');
SET test.uid=''; SET test.jwt='{}';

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
SELECT public.test_assert((public.dsa_public_transparency(greatest(extract(year FROM now())::integer,2026))->'by_source'->>'notice')='<5' AND public.dsa_public_transparency(greatest(extract(year FROM now())::integer,2026))->'by_category'='null'::jsonb,'public statistics hide small counts and categories');
SELECT public.test_assert(public.dsa_raises($$SELECT public.dsa_transparency(now()-interval '1 year',now()+interval '1 day')$$),'visitors cannot read the staff statistics');
RESET ROLE;
SELECT public.test_assert((public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)->>'cases')='11' AND (public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)->'review_results'->>'reversed')='4'
  AND public.dsa_stats(now()-interval '1 day',now()+interval '1 day',false)::text NOT LIKE '%example.invalid%','staff statistics count cases and review results without personal data');
-- A suspended member still gets the mail about the own case.
INSERT INTO public.user_bans(user_id,banned_by,reason,created_at) VALUES ('e1000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000001','DSA test again',now()+interval '1 second');
UPDATE public.dsa_outbox SET state='pending', next_attempt_at=now()-interval '1 second' WHERE id=(SELECT id FROM public.dsa_outbox WHERE party='affected' AND template='decision' AND case_id=(SELECT id FROM k) ORDER BY created_at LIMIT 1);
SELECT public.test_assert((public.dsa_claim_outbox(50)->0->>'email')='dsa-affected@example.invalid','a suspended member is still sent the decision about the own case');
-- Retention: everything is made three years old; only closed cases may be erased.
UPDATE public.dsa_cases SET created_at=now()-interval '3 years', decided_at=CASE WHEN decided_at IS NOT NULL THEN now()-interval '3 years' END;
UPDATE public.dsa_decisions SET created_at=now()-interval '3 years', implemented_at=CASE WHEN implemented_at IS NOT NULL THEN now()-interval '3 years' END;
UPDATE public.dsa_content_restrictions SET lifted_at=now()-interval '3 years' WHERE lifted_at IS NOT NULL;
SELECT public.test_assert(public.dsa_retention() >= 0 AND (SELECT erased_at IS NULL FROM public.dsa_cases WHERE id=(SELECT id FROM k)),'a case that still owes someone a message is not erased');
UPDATE public.dsa_outbox SET state='sent';
SELECT public.test_assert(public.dsa_retention() >= 1,'old closed cases are due for erasure');
SELECT public.test_assert((SELECT count(*) FROM public.dsa_cases WHERE erased_at IS NOT NULL AND (decided_at IS NULL OR status<>'decided'))=0
  AND (SELECT erased_at IS NULL AND explanation IS NOT NULL FROM public.dsa_cases WHERE identity_withheld)
  AND (SELECT erased_at IS NULL FROM public.dsa_cases WHERE id=(SELECT id FROM n))
  AND (SELECT erased_at IS NULL FROM public.dsa_cases WHERE id=(SELECT id FROM a3))
  AND (SELECT erased_at IS NULL FROM public.dsa_cases WHERE id=(SELECT id FROM a5)),'undecided cases, open reviews, measures not carried out and content still hidden are never erased, however old');
SELECT public.test_assert((SELECT erased_at IS NOT NULL FROM public.dsa_cases WHERE id=(SELECT id FROM a1)) AND (SELECT erased_at IS NOT NULL FROM public.dsa_cases WHERE id=(SELECT id FROM a4))
  AND (SELECT count(*) FROM public.dsa_content_restrictions WHERE case_id=(SELECT id FROM a1))=0,'closed cases are erased together with their lifted restrictions');
SELECT public.test_assert((SELECT reporter_user_id IS NULL AND affected_user_id IS NULL AND explanation IS NULL AND content_report_id IS NULL AND erased_at IS NOT NULL FROM public.dsa_cases WHERE id=(SELECT id FROM k))
  AND (SELECT bool_and(facts='') FROM public.dsa_decisions WHERE case_id=(SELECT id FROM k)) AND (SELECT bool_and(detail='{"erased":true}') FROM public.dsa_events WHERE case_id=(SELECT id FROM k))
  AND (SELECT count(*) FROM public.dsa_decisions WHERE case_id=(SELECT id FROM k))=3,'old cases lose their personal details and keep their outcome');
ROLLBACK;
