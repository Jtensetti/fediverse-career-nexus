-- Privacy choices are readable only by their owner. Visitors get a yes/no per
-- section from can_view_profile_section, which reads the choice itself.
DROP POLICY IF EXISTS "Authenticated users can read all visibility settings" ON public.profile_section_visibility;
DROP POLICY IF EXISTS "Anon can read public visibility settings" ON public.profile_section_visibility;
CREATE POLICY "Owners read own section visibility"
ON public.profile_section_visibility FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

-- Same audiences as before, stated as real conditions instead of "true":
-- attendees are readable where their event is, members where their pack is.
ALTER POLICY "Anyone can view event RSVPs" ON public.event_rsvps
USING (EXISTS (SELECT 1 FROM public.events AS visible_event WHERE visible_event.id = event_rsvps.event_id));
ALTER POLICY "Pack members are viewable by everyone" ON public.starter_pack_members
USING (EXISTS (SELECT 1 FROM public.starter_packs AS visible_pack WHERE visible_pack.id = starter_pack_members.pack_id));
