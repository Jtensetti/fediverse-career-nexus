-- Two-way federation: accounts on other servers are shown by name, can be blocked, listed and notified about,
-- and reposts reach other servers. Apart from the address, everything about a remote account is written by its
-- own server, so it is only ever read through remote_accounts(), which returns plain text and https addresses.

-- An ActivityStreams link is a string, an object or a list of either. The depth limit stops hostile nesting.
CREATE FUNCTION public.first_https_url(p_value jsonb, p_depth integer DEFAULT 4) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item jsonb; found text;
BEGIN
  IF p_value IS NULL OR p_depth = 0 THEN RETURN NULL; END IF;
  CASE jsonb_typeof(p_value)
    WHEN 'string' THEN
      found := p_value #>> '{}';
      RETURN CASE WHEN length(found) <= 2048 AND found ~ '^https://[^[:space:]<>"]+$' THEN found END;
    WHEN 'object' THEN
      RETURN coalesce(public.first_https_url(p_value->'url', p_depth - 1), public.first_https_url(p_value->'href', p_depth - 1));
    WHEN 'array' THEN
      FOR item IN SELECT value FROM jsonb_array_elements(p_value) LIMIT 10 LOOP
        found := public.first_https_url(item, p_depth - 1);
        IF found IS NOT NULL THEN RETURN found; END IF;
      END LOOP;
      RETURN NULL;
    ELSE RETURN NULL;
  END CASE;
END $$;

CREATE FUNCTION public.url_host(p_url text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT lower(substring(p_url FROM '^https://([^/:?#@]+)'))
$$;

CREATE FUNCTION public.remote_username(p_document jsonb, p_url text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(substring(p_document->>'preferredUsername' FROM '^[^[:space:]@/<>"]{1,100}$'),
    left(ltrim(substring(p_url FROM '([^/?#]+)/*$'), '@'), 100), 'unknown')
$$;

-- What anyone may know about accounts on other servers: the profile their server publishes, never the stored document.
CREATE FUNCTION public.remote_accounts(p_urls text[]) RETURNS TABLE(actor_url text, username text, host text, name text,
    summary text, avatar_url text, header_url text, profile_url text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT wanted.url, public.remote_username(c.actor_data, wanted.url), public.url_host(wanted.url),
    coalesce(nullif(btrim(left(c.actor_data->>'name', 200)), ''), public.remote_username(c.actor_data, wanted.url)),
    left(c.actor_data->>'summary', 5000), public.first_https_url(c.actor_data->'icon'), public.first_https_url(c.actor_data->'image'),
    coalesce(public.first_https_url(c.actor_data->'url'), wanted.url)
  FROM (SELECT DISTINCT url FROM unnest(p_urls[1:200]) url WHERE public.url_host(url) IS NOT NULL) wanted
  LEFT JOIN public.remote_actors_cache c ON c.actor_url = wanted.url
$$;

-- user@server to the account's address, for accounts Nolto already knows.
CREATE INDEX remote_actors_cache_handle_idx ON public.remote_actors_cache
  (lower(public.remote_username(actor_data, actor_url)), public.url_host(actor_url));
CREATE FUNCTION public.find_remote_account(p_username text, p_host text) RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT actor_url FROM public.remote_actors_cache
  WHERE lower(public.remote_username(actor_data, actor_url)) = lower(p_username) AND public.url_host(actor_url) = lower(p_host)
  ORDER BY last_accessed_at DESC LIMIT 1
$$;

-- One local row per remote account, also when two deliveries arrive at once.
CREATE UNIQUE INDEX actors_remote_actor_url_key ON public.actors (remote_actor_url) WHERE is_remote;
CREATE FUNCTION public.name_remote_actor() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.actors SET preferred_username = public.remote_username(NEW.actor_data, NEW.actor_url)
    WHERE remote_actor_url = NEW.actor_url AND is_remote
      AND preferred_username IS DISTINCT FROM public.remote_username(NEW.actor_data, NEW.actor_url);
  RETURN NULL;
END $$;
CREATE TRIGGER name_remote_actor AFTER INSERT OR UPDATE OF actor_data ON public.remote_actors_cache
  FOR EACH ROW EXECUTE FUNCTION public.name_remote_actor();

-- A member's own blocks of accounts on other servers. Written by the send-follow function, which also tells the other server.
CREATE TABLE public.remote_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_url text NOT NULL CHECK (length(actor_url) <= 2048 AND actor_url LIKE 'https://%'),
  activity_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, actor_url)
);
ALTER TABLE public.remote_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.remote_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.remote_blocks TO authenticated;
GRANT ALL ON public.remote_blocks TO service_role;
CREATE POLICY "Members read their own remote blocks" ON public.remote_blocks FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Verified live session" ON public.remote_blocks AS RESTRICTIVE TO authenticated
  USING ((SELECT public.current_session_is_verified())) WITH CHECK ((SELECT public.current_session_is_verified()));

-- Blocked by Nolto's moderators, or by the member who is looking.
CREATE FUNCTION public.remote_account_is_hidden(p_url text) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_url IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.blocked_domains WHERE host = public.url_host(p_url) AND status = 'blocked')
    OR EXISTS (SELECT 1 FROM public.blocked_actors WHERE actor_url = p_url AND status = 'blocked')
    OR EXISTS (SELECT 1 FROM public.remote_blocks WHERE user_id = (SELECT auth.uid()) AND actor_url = p_url))
$$;

-- The post that a repost points at, when Nolto has it.
CREATE FUNCTION public.reposted_id(p_content jsonb) RETURNS uuid LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_content->'object'->>'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    THEN (p_content->'object'->>'id')::uuid END
$$;
CREATE INDEX ap_objects_reposted_idx ON public.ap_objects (public.reposted_id(content)) WHERE type = 'Announce';

-- Counting stopped with an error at the first repost of an unknown address; drafts and deleted reposts were counted.
CREATE OR REPLACE FUNCTION public.get_batch_boost_counts(post_ids uuid[]) RETURNS TABLE(post_id uuid, boost_count bigint)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.reposted_id(o.content), count(*) FROM public.ap_objects o
  WHERE o.type = 'Announce' AND public.reposted_id(o.content) = ANY (post_ids[1:100])
    AND o.deleted_at IS NULL AND o.moderation_status = 'published'
    AND public.privacy_publisher_is_active(o.attributed_to, o.company_id)
    AND (o.content->'to' ? 'https://www.w3.org/ns/activitystreams#Public' OR o.content->'cc' ? 'https://www.w3.org/ns/activitystreams#Public')
  GROUP BY 1
$$;

-- The comment on a repost was never looked at, only the post it quotes.
CREATE OR REPLACE FUNCTION public.moderation_object_text(p_body jsonb) RETURNS text
  LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE body jsonb := p_body; answer text := ''; item jsonb;
BEGIN
  IF jsonb_typeof(body) <> 'object' THEN RETURN ''; END IF;
  IF body->>'type' IN ('Create', 'Update', 'Announce') AND jsonb_typeof(body->'object') = 'object' THEN
    IF body->>'type' = 'Announce' THEN answer := coalesce(body->>'content', '') || E'\n'; END IF;
    body := body->'object';
  END IF;
  IF jsonb_typeof(body->'content') = 'object' THEN answer := answer || public.moderation_object_text(body->'content');
  ELSE answer := answer || coalesce(body->>'content', ''); END IF;
  answer := answer || E'\n' || coalesce(body->>'name', '') || E'\n' || coalesce(body->>'summary', '');
  IF jsonb_typeof(body->'contentMap') = 'object' THEN
    SELECT answer || E'\n' || coalesce(string_agg(value, E'\n'), '') INTO answer FROM jsonb_each_text(body->'contentMap');
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(
    (CASE WHEN jsonb_typeof(body->'oneOf') = 'array' THEN body->'oneOf' ELSE '[]'::jsonb END) ||
    (CASE WHEN jsonb_typeof(body->'anyOf') = 'array' THEN body->'anyOf' ELSE '[]'::jsonb END) ||
    (CASE WHEN jsonb_typeof(body->'attachment') = 'array' THEN body->'attachment' ELSE '[]'::jsonb END))
  LOOP answer := answer || E'\n' || coalesce(item->>'name', ''); END LOOP;
  RETURN answer;
END $$;

-- Feeds: a repost is as visible as the post it repeats, unless the member wrote something of their own.
CREATE OR REPLACE VIEW public.federated_feed WITH (security_invoker = true) AS
  SELECT ap.id, ap.type, ap.content, ap.attributed_to, ap.company_id, ap.published_at,
    CASE WHEN act.is_remote THEN 'remote'::text ELSE 'local'::text END AS source
  FROM public.ap_objects ap LEFT JOIN public.actors act ON act.id = ap.attributed_to
  WHERE ap.moderation_status = 'published' AND ap.type IN ('Note', 'Article', 'Question', 'Create', 'Announce')
    AND (CASE WHEN ap.type = 'Announce' THEN coalesce(ap.content->>'content', '') <> '' OR EXISTS (
        SELECT 1 FROM public.ap_objects target LEFT JOIN public.actors author ON author.id = target.attributed_to
        WHERE target.id = public.reposted_id(ap.content) AND target.moderation_status = 'published'
          AND NOT public.remote_account_is_hidden(author.remote_actor_url))
      ELSE ap.content->>'inReplyTo' IS NULL AND ap.content->'object'->>'inReplyTo' IS NULL END)
    AND coalesce(ap.content->>'type', '') <> 'Like'
    AND (act.is_remote IS NOT TRUE OR NOT public.remote_account_is_hidden(act.remote_actor_url))
  ORDER BY ap.published_at DESC;

CREATE OR REPLACE FUNCTION public.get_member_feed(p_feed text DEFAULT 'following', p_limit integer DEFAULT 20, p_offset integer DEFAULT 0)
  RETURNS SETOF public.federated_feed LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE chosen_rules jsonb; prefs public.user_feed_preferences; viewer uuid := (SELECT auth.uid());
BEGIN
  IF viewer IS NULL OR NOT public.current_session_is_verified() THEN
    RAISE EXCEPTION 'Sign in to read this feed' USING ERRCODE='42501';
  END IF;
  IF p_feed IS NULL THEN RAISE EXCEPTION 'Unknown feed' USING ERRCODE='22023'; END IF;
  IF p_feed NOT IN ('following','local','federated') THEN
    SELECT rules INTO chosen_rules FROM public.custom_feeds WHERE id::text=p_feed AND user_id=viewer;
    IF NOT FOUND THEN RAISE EXCEPTION 'Feed not available' USING ERRCODE='42501'; END IF;
  END IF;
  SELECT * INTO prefs FROM public.user_feed_preferences WHERE user_id=viewer;
  RETURN QUERY
  SELECT ap.id,ap.type,ap.content,ap.attributed_to,ap.company_id,ap.published_at,
    CASE WHEN a.is_remote THEN 'remote'::text ELSE 'local'::text END
  FROM public.ap_objects ap
  JOIN public.public_actors a ON a.id=ap.attributed_to
  -- The visitor's own access rules decide whether the reposted post can be read at all.
  LEFT JOIN public.ap_objects target ON ap.type='Announce' AND target.id=public.reposted_id(ap.content) AND target.moderation_status='published'
  LEFT JOIN public.public_actors author ON author.id=target.attributed_to
  CROSS JOIN LATERAL (SELECT CASE WHEN ap.type='Create' THEN ap.content->'object'
    WHEN ap.type='Announce' THEN CASE WHEN target.type='Create' THEN target.content->'object' ELSE target.content END
    ELSE ap.content END AS body) n
  CROSS JOIN LATERAL (SELECT lower(regexp_replace(coalesce(n.body->>'content','')||' '||coalesce(n.body->>'name','')||' '||coalesce(n.body->>'summary','')
    ||' '||CASE WHEN ap.type='Announce' THEN coalesce(ap.content->>'content','') ELSE '' END,'<[^>]*>',' ','g')) AS text) plain
  CROSS JOIN LATERAL (SELECT coalesce(array_agg(DISTINCT tag),ARRAY[]::text[]) AS tags FROM (
    SELECT lower(ltrim(value->>'name','#')) AS tag FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(n.body->'tag')='array' THEN n.body->'tag' ELSE '[]'::jsonb END)
      WHERE value->>'type'='Hashtag'
    UNION ALL
    SELECT lower(m[1]) FROM regexp_matches(plain.text,'(?:^|[^[:alnum:]_])#([[:alnum:]_]+)','g') m
  ) found) hashtags
  WHERE ap.moderation_status='published' AND ap.type IN ('Note','Article','Question','Create','Announce')
    AND (ap.type<>'Announce' OR target.id IS NOT NULL OR coalesce(ap.content->>'content','')<>'')
    AND coalesce(n.body->>'type','Note') NOT IN ('Like','Delete','Tombstone')
    AND (p_feed<>'local' OR NOT coalesce(a.is_remote,false))
    AND (coalesce(prefs.show_reposts,true) OR ap.type<>'Announce')
    AND (coalesce(prefs.show_replies,false) OR ap.type='Announce' OR n.body->>'inReplyTo' IS NULL)
    AND NOT public.is_user_blocked(viewer,a.user_id) AND NOT public.is_user_blocked(a.user_id,viewer)
    AND NOT coalesce(public.is_user_blocked(viewer,author.user_id),false) AND NOT coalesce(public.is_user_blocked(author.user_id,viewer),false)
    AND (a.is_remote IS NOT TRUE OR NOT public.remote_account_is_hidden(a.remote_actor_url))
    AND (author.is_remote IS NOT TRUE OR NOT public.remote_account_is_hidden(author.remote_actor_url))
    AND NOT EXISTS (SELECT 1 FROM unnest(prefs.muted_words) word WHERE btrim(word)<>'' AND strpos(plain.text,lower(word))>0)
    AND (coalesce(cardinality(prefs.language_filter),0)=0 OR lower(n.body->>'language')=ANY(prefs.language_filter)
      OR EXISTS(SELECT 1 FROM unnest(prefs.language_filter) lang WHERE n.body->'contentMap' ? lang))
    AND (p_feed<>'following' OR a.user_id=viewer
      OR EXISTS(SELECT 1 FROM public.author_follows f WHERE f.follower_id=viewer AND f.author_id=a.user_id)
      OR EXISTS(SELECT 1 FROM public.user_connections c WHERE c.status='accepted' AND
        ((c.user_id=viewer AND c.connected_user_id=a.user_id) OR (c.connected_user_id=viewer AND c.user_id=a.user_id)))
      OR EXISTS(SELECT 1 FROM public.outgoing_follows f JOIN public.public_actors own ON own.id=f.local_actor_id
        WHERE own.user_id=viewer AND f.status='accepted' AND f.remote_actor_url=a.remote_actor_url))
    AND (chosen_rules IS NULL OR (
      ((chosen_rules->'include_users') ? a.user_id::text
       OR (chosen_rules->'include_actors') ? a.id::text
       OR (chosen_rules->'include_companies') ? ap.company_id::text
       OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(chosen_rules->'include_tags','[]')) tag WHERE lower(ltrim(tag,'#'))=ANY(hashtags.tags))
       OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(chosen_rules->'include_keywords','[]')) word WHERE strpos(plain.text,lower(word))>0))
      AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(chosen_rules->'exclude_tags','[]')) tag WHERE lower(ltrim(tag,'#'))=ANY(hashtags.tags))
      AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(chosen_rules->'exclude_keywords','[]')) word WHERE strpos(plain.text,lower(word))>0)
      AND (coalesce(jsonb_array_length(chosen_rules->'language'),0)=0 OR chosen_rules->'language' ? lower(n.body->>'language'))
    ))
  ORDER BY ap.published_at DESC,ap.id DESC
  LIMIT greatest(1,least(coalesce(p_limit,20),100)) OFFSET greatest(0,least(coalesce(p_offset,0),100000));
END $$;

-- The same replies as before, without hidden accounts and with the author's row, which names authors on other servers.
DROP FUNCTION public.get_post_replies(uuid, integer);
CREATE FUNCTION public.get_post_replies(post_id uuid, max_replies integer DEFAULT 50)
  RETURNS TABLE(id uuid, content jsonb, created_at timestamptz, actor_user_id uuid, actor_username text, company_id uuid, actor_id uuid)
  LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT o.id,CASE WHEN l.reply_id IS NULL THEN o.content ELSE o.content || jsonb_build_object('inReplyTo',l.parent_id::text,'rootPost',l.root_id::text) END,
    o.created_at,a.user_id,a.preferred_username,o.company_id,o.attributed_to
  FROM public.ap_objects o LEFT JOIN public.public_actors a ON a.id=o.attributed_to
    LEFT JOIN public.federation_reply_links l ON l.reply_id=o.id
  WHERE o.type='Note' AND o.moderation_status='published' AND public.privacy_object_is_active(post_id) AND public.privacy_object_is_active(o.id)
    AND (a.is_remote IS NOT TRUE OR NOT public.remote_account_is_hidden(a.remote_actor_url))
    AND (l.root_id=post_id OR o.content->>'inReplyTo'=post_id::text OR o.content->>'rootPost'=post_id::text
      OR o.content->'content'->>'inReplyTo'=post_id::text OR o.content->'content'->>'rootPost'=post_id::text)
  ORDER BY o.created_at,o.id LIMIT greatest(1,least(coalesce(max_replies,50),100));
$$;

CREATE OR REPLACE VIEW public.mastodon_accounts WITH (security_invoker = true) AS
  SELECT m.id::text AS id, a.id AS actor_id, a.user_id, a.preferred_username, a.is_remote, a.remote_actor_url, a.created_at,
    a.follower_count, a.following_count, coalesce(p.fullname, r.name) AS fullname, coalesce(p.bio, r.summary) AS bio,
    coalesce(p.avatar_url, r.avatar_url) AS avatar_url, coalesce(p.header_url, r.header_url) AS header_url
  FROM public.mastodon_account_ids m JOIN public.public_actors a ON a.id = m.actor_id
    LEFT JOIN public.public_profiles p ON p.id = a.user_id
    LEFT JOIN LATERAL public.remote_accounts(ARRAY[a.remote_actor_url]) r ON a.is_remote
  WHERE a.status = 'active' AND public.privacy_actor_is_active(a.id)
    AND (a.is_remote IS NOT TRUE OR NOT public.remote_account_is_hidden(a.remote_actor_url));

-- Who follows a member from other servers, and whom the member follows there: the same as the public ActivityPub lists.
CREATE FUNCTION public.remote_connections(p_user_id uuid, p_followers boolean) RETURNS TABLE(actor_url text, username text, host text,
    name text, avatar_url text, total bigint)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH own AS (SELECT id FROM public.actors WHERE user_id = p_user_id AND NOT is_remote AND status = 'active' AND public.privacy_account_is_active(p_user_id)),
  links AS (
    SELECT f.follower_actor_url AS url, f.created_at FROM public.actor_followers f JOIN own ON own.id = f.local_actor_id WHERE p_followers AND f.status = 'accepted'
    UNION ALL
    SELECT f.remote_actor_url, f.created_at FROM public.outgoing_follows f JOIN own ON own.id = f.local_actor_id WHERE NOT p_followers AND f.status = 'accepted'),
  -- The Bluesky bridge itself is plumbing, not a person.
  people AS (SELECT url, created_at, count(*) OVER () AS total FROM links WHERE url <> 'https://bsky.brid.gy/bsky.brid.gy'
    AND NOT public.remote_account_is_hidden(url) ORDER BY created_at DESC LIMIT 200)
  SELECT r.actor_url, r.username, r.host, r.name, r.avatar_url, people.total
  FROM people JOIN public.remote_accounts(ARRAY(SELECT url FROM people)) r ON r.actor_url = people.url ORDER BY people.created_at DESC
$$;

-- Notices about people on other servers. actor_id stays empty (they have no account here); content names them.
CREATE FUNCTION public.notify_remote(p_actor_url text, p_type text, p_object_id uuid DEFAULT NULL, p_local_actor_id uuid DEFAULT NULL)
  RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE person jsonb; target public.ap_objects; body jsonb; link public.federation_reply_links; notice record;
BEGIN
  IF p_actor_url = 'https://bsky.brid.gy/bsky.brid.gy' OR public.remote_account_is_hidden(p_actor_url) THEN RETURN; END IF;
  SELECT jsonb_strip_nulls(jsonb_build_object('url', r.actor_url, 'name', r.name, 'acct', r.username || '@' || r.host, 'avatar', r.avatar_url))
    INTO person FROM public.remote_accounts(ARRAY[p_actor_url]) r;
  IF person IS NULL THEN RETURN; END IF;
  IF p_object_id IS NOT NULL THEN
    SELECT * INTO target FROM public.ap_objects WHERE id = p_object_id;
    IF target.id IS NULL OR NOT public.privacy_object_is_active(target.id) THEN RETURN; END IF;
    body := CASE WHEN target.type = 'Create' THEN target.content->'object' ELSE target.content END;
    SELECT * INTO link FROM public.federation_reply_links WHERE reply_id = target.id;
  END IF;
  FOR notice IN
    SELECT DISTINCT ON (c.user_id) c.user_id, c.kind FROM (
      SELECT a.user_id, p_type AS kind FROM public.actors a
        WHERE a.id = CASE p_type WHEN 'follow' THEN p_local_actor_id WHEN 'like' THEN target.attributed_to WHEN 'boost' THEN target.attributed_to END
          AND NOT a.is_remote
      UNION ALL
      SELECT a.user_id, 'reply' FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to AND NOT a.is_remote
        WHERE p_type = 'create' AND o.id IN (link.parent_id, link.root_id) AND public.privacy_object_is_active(o.id)
      UNION ALL
      SELECT a.user_id, 'mention' FROM jsonb_array_elements(CASE jsonb_typeof(body->'tag') WHEN 'array' THEN body->'tag'
          WHEN 'object' THEN jsonb_build_array(body->'tag') ELSE '[]'::jsonb END) tag
        JOIN public.actors a ON a.preferred_username = substring(tag->>'href' FROM '/functions/v1/actor/([a-z0-9_]{3,30})$') AND NOT a.is_remote
        WHERE p_type = 'create' AND tag->>'type' = 'Mention'
    ) c
    JOIN public.profiles p ON p.id = c.user_id AND p.deleted_at IS NULL
    WHERE NOT EXISTS (SELECT 1 FROM public.remote_blocks b WHERE b.user_id = c.user_id AND b.actor_url = p_actor_url)
      -- Doing the same thing again, or having it delivered twice, is not news.
      AND NOT EXISTS (SELECT 1 FROM public.notifications n WHERE n.recipient_id = c.user_id AND n.actor_id IS NULL
        AND (n.type = c.kind OR (p_type = 'create' AND n.type IN ('reply', 'mention')))
        AND n.object_id IS NOT DISTINCT FROM p_object_id::text AND strpos(n.content, (person->'url')::text) > 0)
    ORDER BY c.user_id, c.kind DESC LIMIT 50
  LOOP
    INSERT INTO public.notifications(type, recipient_id, object_id, object_type, content)
      VALUES (notice.kind, notice.user_id, p_object_id::text,
        CASE WHEN p_type = 'follow' THEN 'profile' WHEN body->>'inReplyTo' IS NOT NULL THEN 'reply' ELSE 'post' END,
        jsonb_strip_nulls(jsonb_build_object('remote', person, 'parentId', coalesce(link.root_id::text, body->>'rootPost')))::text);
  END LOOP;
END $$;

-- A remote reply or mention that waited for review is announced when it is let through.
CREATE FUNCTION public.notify_released_remote_post() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.notify_remote(a.remote_actor_url, 'create', NEW.id) FROM public.actors a WHERE a.id = NEW.attributed_to AND a.is_remote;
  RETURN NULL;
END $$;
CREATE TRIGGER notify_released_remote_post AFTER UPDATE OF moderation_status ON public.ap_objects FOR EACH ROW
  WHEN (OLD.moderation_status <> 'published' AND NEW.moderation_status = 'published') EXECUTE FUNCTION public.notify_released_remote_post();

-- The other server says that the account is gone: nothing about it stays except members' own blocks.
CREATE FUNCTION public.forget_remote_actor(p_url text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.actor_followers WHERE follower_actor_url = p_url;
  DELETE FROM public.outgoing_follows WHERE remote_actor_url = p_url;
  DELETE FROM public.notifications WHERE actor_id IS NULL AND strpos(content, to_jsonb(p_url)::text) > 0;
  DELETE FROM public.inbox_items WHERE sender = p_url;
  DELETE FROM public.remote_poll_votes WHERE actor_url = p_url;
  DELETE FROM public.activities WHERE payload->>'actor' = p_url;
  DELETE FROM public.actors WHERE remote_actor_url = p_url AND is_remote;
  DELETE FROM public.remote_actors_cache WHERE actor_url = p_url;
END $$;

-- The stored profile gives posts, followers and blocks their names, so only profiles nothing refers to are cleared.
DROP FUNCTION public.cleanup_expired_actor_cache();
CREATE FUNCTION public.cleanup_expired_actor_cache(p_dry_run boolean DEFAULT false) RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE unused text[];
BEGIN
  SELECT coalesce(array_agg(c.actor_url), '{}') INTO unused FROM public.remote_actors_cache c WHERE c.expires_at < now()
    AND NOT EXISTS (SELECT 1 FROM public.actors WHERE remote_actor_url = c.actor_url AND is_remote)
    AND NOT EXISTS (SELECT 1 FROM public.actor_followers WHERE follower_actor_url = c.actor_url)
    AND NOT EXISTS (SELECT 1 FROM public.outgoing_follows WHERE remote_actor_url = c.actor_url)
    AND NOT EXISTS (SELECT 1 FROM public.remote_blocks WHERE actor_url = c.actor_url);
  IF NOT p_dry_run THEN DELETE FROM public.remote_actors_cache WHERE actor_url = ANY (unused); END IF;
  RETURN cardinality(unused);
END $$;

-- Members' public reposts are part of what other servers may read.
-- Recreated, because the order of its columns differs between databases.
DROP VIEW public.federation_public_objects;
CREATE VIEW public.federation_public_objects WITH (security_invoker = true) AS
  SELECT o.id, o.type, o.attributed_to, o.content, o.published_at, o.created_at, o.updated_at, o.content_warning, o.company_id,
    o.remote_object_id, o.deleted_at, o.moderation_status, o.moderation_revision, o.moderation_reason
  FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to
    CROSS JOIN LATERAL (SELECT CASE WHEN o.type = 'Create' THEN o.content->'object' ELSE o.content END AS body) n
  WHERE a.is_remote = false AND a.status = 'active' AND a.public_key IS NOT NULL AND o.deleted_at IS NULL
    AND o.moderation_status = 'published' AND public.privacy_actor_is_active(a.id)
    AND ((o.type IN ('Create', 'Note', 'Article', 'Question') AND n.body->>'type' IN ('Note', 'Article', 'Question'))
      OR (o.type = 'Announce' AND public.reposted_id(o.content) IS NOT NULL))
    AND (n.body->'to' ? 'https://www.w3.org/ns/activitystreams#Public' OR n.body->'cc' ? 'https://www.w3.org/ns/activitystreams#Public');
REVOKE ALL ON public.federation_public_objects FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.federation_public_objects TO service_role;

CREATE OR REPLACE FUNCTION public.queue_local_content() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE row_data public.ap_objects; object_data jsonb; activity_kind text; snapshot jsonb;
BEGIN
  IF TG_OP='DELETE' THEN
    IF OLD.deleted_at IS NOT NULL OR OLD.moderation_status<>'published' THEN RETURN NULL; END IF;
    row_data:=OLD; activity_kind:='Delete';
  ELSIF TG_OP='UPDATE' AND OLD.deleted_at IS NULL AND OLD.moderation_status='published' AND (NEW.deleted_at IS NOT NULL OR NEW.moderation_status<>'published') THEN
    row_data:=OLD; activity_kind:='Delete';
  ELSIF TG_OP='UPDATE' AND NEW.deleted_at IS NULL AND NEW.moderation_status='published' AND OLD.moderation_status<>'published' THEN
    DELETE FROM public.federation_tombstones WHERE id=NEW.id;
    row_data:=NEW; activity_kind:='Create';
  ELSIF TG_OP='UPDATE' THEN
    IF NEW.moderation_status<>'published' OR NEW.deleted_at IS NOT NULL OR NEW.content IS NOT DISTINCT FROM OLD.content THEN RETURN NULL; END IF;
    row_data:=NEW; activity_kind:='Update';
  ELSE
    IF NEW.moderation_status<>'published' THEN RETURN NULL; END IF;
    row_data:=NEW; activity_kind:='Create';
  END IF;
  object_data:=CASE WHEN row_data.type='Create' THEN row_data.content->'object' ELSE row_data.content END;
  IF activity_kind='Delete' THEN
    DELETE FROM public.federation_queue_partitioned WHERE activity->>'object_id'=row_data.id::text OR activity->'snapshot'->>'id'=row_data.id::text;
    DELETE FROM public.activities WHERE actor_id=row_data.attributed_to AND
      (payload->'object'->>'id'=object_data->>'id' OR payload->>'object'=object_data->>'id');
  END IF;
  IF NOT coalesce((row_data.type IN ('Create','Note','Article','Question') AND object_data->>'type' IN ('Note','Article','Question'))
      OR (row_data.type='Announce' AND public.reposted_id(row_data.content) IS NOT NULL),false)
    OR NOT coalesce((object_data->'to' ? 'https://www.w3.org/ns/activitystreams#Public') OR (object_data->'cc' ? 'https://www.w3.org/ns/activitystreams#Public'),false)
    OR NOT EXISTS(SELECT 1 FROM public.actors WHERE id=row_data.attributed_to AND NOT is_remote AND status='active' AND public_key IS NOT NULL)
    -- A repost without a comment has nothing of its own to correct.
    OR (row_data.type='Announce' AND activity_kind='Update' AND coalesce(row_data.content->>'content','')='')
  THEN RETURN NULL; END IF;
  IF activity_kind='Delete' THEN
    INSERT INTO public.federation_tombstones(id) VALUES(row_data.id) ON CONFLICT DO NOTHING;
    -- Everyone who was sent the post must hear that it is gone, so the addresses stay: who it answered and mentioned, never what it said.
    snapshot:=jsonb_build_object('id',row_data.id,'type',row_data.type,'content',jsonb_strip_nulls(jsonb_build_object('type',object_data->>'type',
      'to',jsonb_build_array('https://www.w3.org/ns/activitystreams#Public'),'cc',coalesce(object_data->'cc','[]'),
      'inReplyTo',object_data->'inReplyTo','object',CASE WHEN row_data.type='Announce' THEN jsonb_build_object('id',public.reposted_id(row_data.content)) END,
      'content',CASE WHEN coalesce(object_data->>'content','')<>'' THEN (SELECT coalesce(string_agg(DISTINCT m[1],' '),'-')
        FROM regexp_matches(object_data->>'content','(@[A-Za-z0-9_.-]+@[A-Za-z0-9.-]+)','g') m) END)));
  ELSE snapshot:=to_jsonb(row_data); END IF;
  INSERT INTO public.federation_queue_partitioned(actor_id,activity,status,partition_key,priority)
    VALUES(row_data.attributed_to,jsonb_build_object('type',activity_kind,'needs_enrichment',true,'object_id',row_data.id,
      'activity_id',gen_random_uuid(),'snapshot',snapshot),'pending',public.actor_id_to_partition_key(row_data.attributed_to),5);
  RETURN NULL;
END $$;

-- Polls work across servers: members vote elsewhere, and people elsewhere vote here. Who voted is shown to nobody.
CREATE TABLE public.remote_poll_votes (
  poll_id uuid NOT NULL REFERENCES public.ap_objects(id) ON DELETE CASCADE,
  actor_url text NOT NULL,
  option_index integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, actor_url, option_index)
);
CREATE INDEX remote_poll_votes_actor_idx ON public.remote_poll_votes (actor_url);
ALTER TABLE public.remote_poll_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.remote_poll_votes FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.remote_poll_votes TO service_role;

CREATE FUNCTION public.record_remote_vote(p_poll_id uuid, p_actor_url text, p_option text) RETURNS boolean
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE question jsonb; owner_id uuid; choice integer;
BEGIN
  SELECT CASE WHEN o.type = 'Create' THEN o.content->'object' ELSE o.content END, a.user_id INTO question, owner_id
    FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to
    WHERE o.id = p_poll_id AND NOT a.is_remote AND o.moderation_status = 'published' AND public.privacy_object_is_active(o.id) FOR UPDATE OF o;
  IF question IS NULL OR question->>'type' IS DISTINCT FROM 'Question' OR coalesce((question->>'endTime')::timestamptz <= clock_timestamp(), true)
    OR EXISTS (SELECT 1 FROM public.remote_blocks WHERE user_id = owner_id AND actor_url = p_actor_url) THEN RETURN false; END IF;
  SELECT i - 1 INTO choice FROM jsonb_array_elements(coalesce(question->'oneOf', question->'anyOf')) WITH ORDINALITY AS option(body, i)
    WHERE body->>'name' = p_option ORDER BY i LIMIT 1;
  IF choice IS NULL OR (question ? 'oneOf' AND EXISTS (SELECT 1 FROM public.remote_poll_votes WHERE poll_id = p_poll_id AND actor_url = p_actor_url)) THEN RETURN false; END IF;
  INSERT INTO public.remote_poll_votes(poll_id, actor_url, option_index) VALUES (p_poll_id, p_actor_url, choice) ON CONFLICT DO NOTHING;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.published_count(p_value jsonb) RETURNS bigint LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN jsonb_typeof(p_value) = 'number' THEN least(greatest(p_value::numeric, 0), 1000000000000)::bigint ELSE 0 END
$$;

-- The author's server counts the votes, so for a poll from elsewhere its figures apply once they include the member's own.
CREATE OR REPLACE FUNCTION public.get_poll_results(poll_uuid uuid) RETURNS TABLE(option_index integer, vote_count bigint, voters_count bigint)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH question AS (SELECT public.readable_poll(poll_uuid) AS body),
  votes AS (
    SELECT pv.option_index, pv.user_id::text AS voter FROM public.poll_votes pv, question q
      WHERE pv.poll_id = poll_uuid AND q.body IS NOT NULL AND public.privacy_account_is_active(pv.user_id)
    UNION ALL SELECT r.option_index, r.actor_url FROM public.remote_poll_votes r, question q WHERE r.poll_id = poll_uuid AND q.body IS NOT NULL),
  published AS (SELECT q.body FROM question q JOIN public.ap_objects o ON o.id = poll_uuid WHERE o.remote_object_id IS NOT NULL),
  options AS (SELECT generate_series(0, jsonb_array_length(coalesce(body->'oneOf', body->'anyOf', '[]'::jsonb)) - 1) AS i FROM question)
  SELECT o.i,
    greatest(count(v.voter), (SELECT public.published_count(coalesce(p.body->'oneOf', p.body->'anyOf')->o.i->'replies'->'totalItems') FROM published p)),
    greatest((SELECT count(DISTINCT voter) FROM votes), (SELECT public.published_count(p.body->'votersCount') FROM published p))
  FROM options o LEFT JOIN votes v ON v.option_index = o.i GROUP BY o.i ORDER BY o.i;
$$;

CREATE OR REPLACE FUNCTION public.set_poll_votes(p_poll_id uuid, p_option_indices integer[]) RETURNS void
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); question jsonb; options jsonb; author record; voter uuid;
BEGIN
  IF caller IS NULL OR NOT public.current_session_is_verified() THEN
    RAISE EXCEPTION 'Verified session required' USING ERRCODE='42501';
  END IF;
  SELECT o.remote_object_id, a.is_remote, a.remote_actor_url INTO author
    FROM public.ap_objects o JOIN public.actors a ON a.id = o.attributed_to WHERE o.id = p_poll_id FOR UPDATE OF o;
  question := public.readable_poll(p_poll_id);
  IF question IS NULL OR public.remote_account_is_hidden(author.remote_actor_url) THEN RAISE EXCEPTION 'Poll unavailable' USING ERRCODE='42501'; END IF;
  -- Other servers may leave a poll open without an end; Nolto's own always have one.
  IF coalesce((question->>'endTime')::timestamptz <= clock_timestamp(), NOT author.is_remote) OR question->>'closed' IS NOT NULL THEN
    RAISE EXCEPTION 'Poll has closed' USING ERRCODE='23514';
  END IF;
  options := coalesce(question->'oneOf', question->'anyOf');
  IF p_option_indices IS NULL OR cardinality(p_option_indices) NOT BETWEEN 1 AND jsonb_array_length(options)
    OR array_position(p_option_indices, NULL) IS NOT NULL
    OR (question ? 'oneOf' AND cardinality(p_option_indices) <> 1)
    OR (SELECT count(DISTINCT i) FROM unnest(p_option_indices) i) <> cardinality(p_option_indices)
    OR EXISTS (SELECT 1 FROM unnest(p_option_indices) i WHERE i < 0 OR i >= jsonb_array_length(options)) THEN
    RAISE EXCEPTION 'Invalid ballot' USING ERRCODE='23514';
  END IF;
  IF author.is_remote THEN
    -- A vote that has been sent to another server cannot be taken back or changed.
    IF EXISTS (SELECT 1 FROM public.poll_votes WHERE poll_id = p_poll_id AND user_id = caller) THEN
      RAISE EXCEPTION 'Already voted' USING ERRCODE='23514';
    END IF;
    SELECT id INTO voter FROM public.actors WHERE user_id = caller AND NOT is_remote AND status = 'active' AND public_key IS NOT NULL;
    IF voter IS NULL THEN RAISE EXCEPTION 'Federation is not enabled' USING ERRCODE='42501'; END IF;
    INSERT INTO public.federation_queue_partitioned(actor_id, activity, status, partition_key, priority)
      SELECT voter, jsonb_build_object('type', 'Create', 'interaction', 'vote', 'snapshot', jsonb_build_object('vote_id', gen_random_uuid(),
        'poll', author.remote_object_id, 'author', author.remote_actor_url, 'option', options->i->>'name')), 'pending', public.actor_id_to_partition_key(voter), 5
      FROM unnest(p_option_indices) i;
  END IF;
  DELETE FROM public.poll_votes WHERE poll_id = p_poll_id AND user_id = caller;
  INSERT INTO public.poll_votes(poll_id, user_id, option_index) SELECT p_poll_id, caller, i FROM unnest(p_option_indices) i;
END $$;

REVOKE ALL ON FUNCTION public.first_https_url(jsonb, integer), public.url_host(text), public.remote_username(jsonb, text), public.reposted_id(jsonb),
  public.remote_accounts(text[]), public.find_remote_account(text, text), public.remote_account_is_hidden(text), public.remote_connections(uuid, boolean),
  public.get_post_replies(uuid, integer), public.name_remote_actor(), public.notify_remote(text, text, uuid, uuid), public.notify_released_remote_post(),
  public.forget_remote_actor(text), public.cleanup_expired_actor_cache(boolean),
  public.record_remote_vote(uuid, text, text), public.published_count(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reposted_id(jsonb), public.remote_accounts(text[]), public.find_remote_account(text, text),
  public.remote_account_is_hidden(text), public.remote_connections(uuid, boolean), public.get_post_replies(uuid, integer) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.first_https_url(jsonb, integer), public.url_host(text), public.remote_username(jsonb, text),
  public.notify_remote(text, text, uuid, uuid), public.forget_remote_actor(text), public.cleanup_expired_actor_cache(boolean),
  public.record_remote_vote(uuid, text, text) TO service_role;
