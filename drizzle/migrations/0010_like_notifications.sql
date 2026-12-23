-- Tell members when someone here reacts to their post or reply. The old trigger listened for Like rows
-- in ap_objects, which nothing writes any more, and would have failed on the first one.
DROP TRIGGER IF EXISTS on_post_reaction ON public.ap_objects;
DROP FUNCTION IF EXISTS public.notify_post_reaction();

CREATE FUNCTION public.notify_local_reaction() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE recipient uuid; body jsonb;
BEGIN
  IF NEW.target_type NOT IN ('post', 'reply') THEN RETURN NULL; END IF;
  SELECT a.user_id, CASE WHEN o.type = 'Create' THEN o.content->'object' ELSE o.content END INTO recipient, body
    FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to AND NOT a.is_remote
    WHERE o.id = NEW.target_id AND o.moderation_status = 'published' AND public.privacy_object_is_active(o.id);
  IF recipient IS NULL OR recipient = NEW.user_id OR NOT public.privacy_account_is_active(NEW.user_id)
    OR public.is_user_banned(NEW.user_id)
    OR EXISTS (SELECT 1 FROM public.user_blocks b WHERE (b.blocker_id = recipient AND b.blocked_user_id = NEW.user_id)
      OR (b.blocker_id = NEW.user_id AND b.blocked_user_id = recipient))
    -- Taking a reaction back and giving it again is not news.
    OR EXISTS (SELECT 1 FROM public.notifications n WHERE n.recipient_id = recipient AND n.actor_id = NEW.user_id
      AND n.type = 'like' AND n.object_id = NEW.target_id::text) THEN RETURN NULL; END IF;
  INSERT INTO public.notifications(type, recipient_id, actor_id, object_id, object_type, content)
    VALUES ('like', recipient, NEW.user_id, NEW.target_id::text, NEW.target_type,
      jsonb_strip_nulls(jsonb_build_object('reaction', NEW.reaction,
        'parentId', CASE WHEN NEW.target_type = 'reply' THEN coalesce(body->>'rootPost', body->>'inReplyTo') END))::text);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.notify_local_reaction() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER notify_local_reaction AFTER INSERT ON public.reactions FOR EACH ROW EXECUTE FUNCTION public.notify_local_reaction();
