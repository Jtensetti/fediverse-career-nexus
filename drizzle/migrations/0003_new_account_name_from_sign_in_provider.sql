CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE chosen text := lower(nullif(trim(NEW.raw_user_meta_data->>'preferred_username'), ''));
  -- Email sign-up sends fullname; Google and Apple send full_name or name.
  shown text := coalesce(nullif(trim(NEW.raw_user_meta_data->>'fullname'), ''),
    nullif(trim(NEW.raw_user_meta_data->>'full_name'), ''), nullif(trim(NEW.raw_user_meta_data->>'name'), ''));
BEGIN
  IF chosen IS NOT NULL AND (chosen !~ '^[a-z0-9_]{3,30}$' OR chosen IN ('admin','administrator','support','security','nolto','root','system','moderator')) THEN
    RAISE EXCEPTION 'Invalid or reserved username';
  END IF;
  INSERT INTO public.profiles (id, username, fullname, created_at, updated_at)
    VALUES (NEW.id, coalesce(chosen, 'user_' || substr(replace(NEW.id::text, '-', ''), 1, 24)),
      left(shown, 100), now(), now());
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, 'user') ON CONFLICT (user_id, role) DO NOTHING;
  INSERT INTO public.user_settings (user_id, theme, show_network_connections)
    VALUES (NEW.id, 'system', true) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END $function$;
