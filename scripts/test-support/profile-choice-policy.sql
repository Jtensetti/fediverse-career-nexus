-- Privacy choices are readable only by their owner. Visitors get a yes/no per
-- section from can_view_profile_section, which reads the choice itself.
DROP POLICY IF EXISTS "Authenticated users can read all visibility settings" ON public.profile_section_visibility;
DROP POLICY IF EXISTS "Anon can read public visibility settings" ON public.profile_section_visibility;
CREATE POLICY "Owners read own section visibility"
ON public.profile_section_visibility FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);
