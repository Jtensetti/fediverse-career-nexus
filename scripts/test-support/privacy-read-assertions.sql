-- Disposable database only. No live accounts or email delivery.
BEGIN;
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('d1000000-0000-4000-8000-000000000001','visibility-owner@example.invalid',now(),'{"preferred_username":"visibility_owner"}'),
('d1000000-0000-4000-8000-000000000002','visibility-guest@example.invalid',now(),'{"preferred_username":"visibility_guest"}'),
('d1000000-0000-4000-8000-000000000003','visibility-other@example.invalid',now(),'{"preferred_username":"visibility_other"}');
INSERT INTO auth.sessions(id,user_id) VALUES
('d2000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001'),
('d2000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002'),
('d2000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000003');
INSERT INTO public.events(id,user_id,title,start_date,visibility) VALUES
('d3000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','Public',now()+interval '1 day','public'),
('d3000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001','Private',now()+interval '1 day','private'),
('d3000000-0000-4000-8000-000000000003','d1000000-0000-4000-8000-000000000001','Connections',now()+interval '1 day','connections');
INSERT INTO public.event_rsvps(event_id,user_id,status)
SELECT id,'d1000000-0000-4000-8000-000000000002','attending' FROM public.events WHERE id::text LIKE 'd3000000-%';
INSERT INTO public.starter_packs(id,creator_id,name,slug) VALUES
('d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000001','Visibility pack','visibility-regression');
INSERT INTO public.starter_pack_members(pack_id,user_id,added_by) VALUES
('d4000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000001');
INSERT INTO public.profile_section_visibility(user_id,section,visibility) VALUES
('d1000000-0000-4000-8000-000000000001','experience','connections');

SET test.role='anon'; SET test.uid=''; SET test.jwt='{}'; SET ROLE anon;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id::text LIKE 'd3000000-%')=1,'anonymous sees only public-event attendees');
SELECT public.test_assert((SELECT count(*) FROM public.starter_pack_members WHERE pack_id='d4000000-0000-4000-8000-000000000001')=0,'signed-out visitors cannot enumerate pack members');
SELECT public.test_assert((SELECT count(*) FROM public.starter_packs WHERE id='d4000000-0000-4000-8000-000000000001')=1,'public pack information remains available');
RESET ROLE;

SET test.role='authenticated'; SET test.uid='d1000000-0000-4000-8000-000000000003';
SET test.jwt='{"session_id":"d2000000-0000-4000-8000-000000000003","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id::text LIKE 'd3000000-%')=1,'unconnected and uninvited member sees only public attendees');
SELECT public.test_assert((SELECT count(*) FROM public.starter_pack_members WHERE pack_id='d4000000-0000-4000-8000-000000000001')=1,'verified signed-in members can read pack membership');
SELECT public.test_assert(NOT public.can_view_profile_section('d1000000-0000-4000-8000-000000000001','experience'),'unconnected member cannot read connections-only profile section');
SELECT public.test_assert((SELECT count(*) FROM public.profile_section_visibility WHERE user_id='d1000000-0000-4000-8000-000000000001')=0,'another member cannot read the owner privacy choices');
SELECT public.test_assert(public.can_view_profile_section('d1000000-0000-4000-8000-000000000001','education'),'a section without a choice stays visible through the permission result');
RESET ROLE;

SET test.role='anon'; SET test.uid=''; SET test.jwt='{}'; SET ROLE anon;
SELECT public.test_assert((SELECT count(*) FROM public.profile_section_visibility)=0,'signed-out visitors cannot read any privacy choices');
SELECT public.test_assert(NOT public.can_view_profile_section('d1000000-0000-4000-8000-000000000001','experience'),'signed-out visitor is denied the connections-only section');
RESET ROLE;

SET test.role='authenticated'; SET test.uid='d1000000-0000-4000-8000-000000000001';
SET test.jwt='{"session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert((SELECT visibility::text FROM public.profile_section_visibility WHERE user_id='d1000000-0000-4000-8000-000000000001' AND section='experience')='connections','owner still reads own privacy choice');
RESET ROLE;

SET test.uid='d1000000-0000-4000-8000-000000000001';
SET test.jwt='{"session_id":"d2000000-0000-4000-8000-000000000001","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id::text LIKE 'd3000000-%')=3,'event owner sees all own event attendees');
INSERT INTO public.event_invitations(event_id,user_id) VALUES
('d3000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000002');
RESET ROLE;

SET test.uid='d1000000-0000-4000-8000-000000000002';
SET test.jwt='{"session_id":"d2000000-0000-4000-8000-000000000002","aal":"aal1"}'; SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id::text LIKE 'd3000000-%')=2,'invitee sees private attendees but RSVP alone does not grant connections-event access');
UPDATE public.event_rsvps SET status='maybe' WHERE event_id='d3000000-0000-4000-8000-000000000002' AND user_id=auth.uid();
SELECT public.test_assert((SELECT status FROM public.event_rsvps WHERE event_id='d3000000-0000-4000-8000-000000000002')='maybe','visible-event RSVP updates still work');
RESET ROLE;
DELETE FROM public.event_invitations WHERE event_id='d3000000-0000-4000-8000-000000000002';
INSERT INTO public.user_connections(user_id,connected_user_id,status) VALUES
('d1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000002','accepted');
SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id='d3000000-0000-4000-8000-000000000002')=0,'revoked invitation hides even own RSVP');
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id='d3000000-0000-4000-8000-000000000003')=1,'accepted connection sees connection-event attendees');
RESET ROLE;
DELETE FROM public.user_connections WHERE user_id='d1000000-0000-4000-8000-000000000001' AND connected_user_id='d1000000-0000-4000-8000-000000000002';
SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id='d3000000-0000-4000-8000-000000000003')=0,'removed connection hides attendees immediately');
RESET ROLE;

SET test.uid='d1000000-0000-4000-8000-000000000003'; SET test.jwt='{}'; SET ROLE authenticated;
SELECT public.test_assert((SELECT count(*) FROM public.starter_pack_members WHERE pack_id='d4000000-0000-4000-8000-000000000001')=0,'unverified session cannot read pack members');
RESET ROLE;
UPDATE public.profiles SET deleted_at=now() WHERE id='d1000000-0000-4000-8000-000000000001';
SET test.role='anon'; SET test.uid=''; SET test.jwt='{}'; SET ROLE anon;
SELECT public.test_assert((SELECT count(*) FROM public.event_rsvps WHERE event_id::text LIKE 'd3000000-%')=0,'hidden event owner hides public attendees too');
RESET ROLE;
-- A new account keeps the name its sign-in provider supplied.
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
('d9000001-0000-4000-8000-000000000000','provider-one@example.invalid',now(),'{"full_name":"Greta Provider","name":"Greta P","picture":"https://lh3.googleusercontent.com/a/x"}'),
('d9000002-0000-4000-8000-000000000000','provider-two@example.invalid',now(),'{"name":"  Only Name  "}'),
('d9000003-0000-4000-8000-000000000000','provider-three@example.invalid',now(),'{"fullname":"Chosen Name","full_name":"Other Name","preferred_username":"chosen_name"}'),
('d9000004-0000-4000-8000-000000000000','provider-four@example.invalid',now(),'{"full_name":"   "}');
SELECT public.test_assert((SELECT fullname FROM public.profiles WHERE id='d9000001-0000-4000-8000-000000000000')='Greta Provider','provider full name becomes the profile name');
SELECT public.test_assert((SELECT fullname FROM public.profiles WHERE id='d9000002-0000-4000-8000-000000000000')='Only Name','provider name is used when no full name is supplied');
SELECT public.test_assert((SELECT fullname FROM public.profiles WHERE id='d9000003-0000-4000-8000-000000000000')='Chosen Name','a name entered at sign-up wins over the provider name');
SELECT public.test_assert((SELECT fullname FROM public.profiles WHERE id='d9000004-0000-4000-8000-000000000000') IS NULL,'a blank provider name leaves the profile name empty');
SELECT public.test_assert((SELECT avatar_url FROM public.profiles WHERE id='d9000001-0000-4000-8000-000000000000') IS NULL,'a provider picture link is never stored as the profile picture directly');
-- One-time terms notice: the ledger and audience are for the backend only, and a mailbox is claimed once.
RESET ROLE;
SELECT public.test_assert(NOT has_table_privilege('anon','public.terms_notice_deliveries','SELECT') AND NOT has_table_privilege('authenticated','public.terms_notice_deliveries','SELECT,INSERT,UPDATE,DELETE'),'members and visitors cannot touch the terms notice ledger');
SELECT public.test_assert(NOT has_function_privilege('anon','public.terms_notice_audience()','EXECUTE') AND NOT has_function_privilege('authenticated','public.terms_notice_audience()','EXECUTE') AND NOT has_function_privilege('authenticated','public.claim_terms_notice(text,uuid,text)','EXECUTE'),'members and visitors cannot list the audience or claim a delivery');
SELECT public.test_assert(public.claim_terms_notice('2027-01-23','d9000001-0000-4000-8000-000000000000','hash-a'),'first claim succeeds');
SELECT public.test_assert(NOT public.claim_terms_notice('2027-01-23','d9000001-0000-4000-8000-000000000000','hash-a'),'a claimed delivery is not claimed twice');
SELECT public.test_assert(NOT public.claim_terms_notice('2027-01-23','d9000002-0000-4000-8000-000000000000','hash-a'),'the same mailbox is not claimed for a second account');
UPDATE public.terms_notice_deliveries SET state='failed' WHERE user_id='d9000001-0000-4000-8000-000000000000';
SELECT public.test_assert(public.claim_terms_notice('2027-01-23','d9000001-0000-4000-8000-000000000000','hash-a'),'a failed delivery may be retried');
UPDATE public.terms_notice_deliveries SET state='sent' WHERE user_id='d9000001-0000-4000-8000-000000000000';
SELECT public.test_assert(NOT public.claim_terms_notice('2027-01-23','d9000001-0000-4000-8000-000000000000','hash-a'),'a sent delivery is never claimed again');
SELECT public.test_assert((SELECT count(*) FROM public.terms_notice_audience() WHERE user_id='d9000001-0000-4000-8000-000000000000' AND profile_state='active' AND NOT banned)=1,'the audience lists an active account once');
ROLLBACK;
