-- A reaction is as visible as what it reacts to, for reading and for reacting. Message reactions were left out
-- of the rule, so nobody could see them, and nothing stopped a reaction to a post or message one cannot see.
-- Runs as the visitor, so the target's own access rules decide.
CREATE FUNCTION public.can_see_reaction_target(kind text, target uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT CASE kind
    WHEN 'post' THEN EXISTS (SELECT 1 FROM public.ap_objects o WHERE o.id = target)
    WHEN 'reply' THEN EXISTS (SELECT 1 FROM public.ap_objects o WHERE o.id = target)
      OR EXISTS (SELECT 1 FROM public.post_replies r WHERE r.id = target)
    WHEN 'message' THEN EXISTS (SELECT 1 FROM public.messages m WHERE m.id = target)
    ELSE false END
$$;
REVOKE ALL ON FUNCTION public.can_see_reaction_target(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_see_reaction_target(text, uuid) TO anon, authenticated;

DROP POLICY "Read reactions only with their target" ON public.reactions;
CREATE POLICY "Read reactions only with their target" ON public.reactions
  AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (public.can_see_reaction_target(target_type, target_id));
CREATE POLICY "React only to what you can see" ON public.reactions
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.can_see_reaction_target(target_type, target_id));
CREATE POLICY "Move a reaction only to what you can see" ON public.reactions
  AS RESTRICTIVE FOR UPDATE TO authenticated WITH CHECK (public.can_see_reaction_target(target_type, target_id));

-- The same notice as for posts now covers messages: the sender hears about the other person's reaction.
CREATE OR REPLACE FUNCTION public.notify_local_reaction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE recipient uuid; body jsonb; notice text := 'like';
BEGIN
  IF NEW.target_type = 'message' THEN
    notice := 'message_reaction';
    SELECT m.sender_id INTO recipient FROM public.messages m WHERE m.id = NEW.target_id AND m.recipient_id = NEW.user_id;
  ELSE
    SELECT a.user_id, CASE WHEN o.type = 'Create' THEN o.content->'object' ELSE o.content END INTO recipient, body
      FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to AND NOT a.is_remote
      WHERE o.id = NEW.target_id AND o.moderation_status = 'published' AND public.privacy_object_is_active(o.id);
  END IF;
  IF recipient IS NULL OR recipient = NEW.user_id OR NOT public.privacy_account_is_active(NEW.user_id)
    OR public.is_user_banned(NEW.user_id)
    OR NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = recipient)
    OR EXISTS (SELECT 1 FROM public.user_blocks b WHERE (b.blocker_id = recipient AND b.blocked_user_id = NEW.user_id)
      OR (b.blocker_id = NEW.user_id AND b.blocked_user_id = recipient))
    -- Taking a reaction back and giving it again is not news.
    OR EXISTS (SELECT 1 FROM public.notifications n WHERE n.recipient_id = recipient AND n.actor_id = NEW.user_id
      AND n.type = notice AND n.object_id = NEW.target_id::text) THEN RETURN NULL; END IF;
  INSERT INTO public.notifications(type, recipient_id, actor_id, object_id, object_type, content)
    VALUES (notice, recipient, NEW.user_id, NEW.target_id::text, NEW.target_type,
      jsonb_strip_nulls(jsonb_build_object('reaction', NEW.reaction,
        'parentId', CASE WHEN NEW.target_type = 'reply' THEN coalesce(body->>'rootPost', body->>'inReplyTo') END))::text);
  RETURN NULL;
END $$;
