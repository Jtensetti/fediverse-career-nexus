-- Replies are readable where their post is: the same audience as before,
-- stated as a real condition instead of "true".
ALTER POLICY "Anyone can view post replies" ON public.post_replies
USING (EXISTS (SELECT 1 FROM public.ap_objects AS visible_post WHERE visible_post.id = post_replies.post_id));

-- The cache of other servers' account documents is read only by server-side
-- federation code, which does not need a public read rule.
DROP POLICY IF EXISTS "Anyone can read remote actors cache" ON public.remote_actors_cache;
DROP POLICY IF EXISTS "Anyone can view remote actors cache" ON public.remote_actors_cache;
