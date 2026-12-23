-- Replies are rows in ap_objects now; post_replies only holds the older ones. The rule knew only the old
-- table, so a reaction to a newer reply could not be read, counted or taken back, even by its owner.
DROP POLICY "Read reactions only with their target" ON public.reactions;
CREATE POLICY "Read reactions only with their target" ON public.reactions
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING ((target_type IN ('post', 'reply') AND EXISTS (SELECT 1 FROM public.ap_objects o WHERE o.id = target_id))
    OR (target_type = 'reply' AND EXISTS (SELECT 1 FROM public.post_replies r WHERE r.id = target_id)));
