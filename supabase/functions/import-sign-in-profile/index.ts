import { serviceClient, jsonResponse } from '../_shared/local-actor.ts';
import { postHandler, requireUser } from '../_shared/user-auth.ts';
import { outboundBudget } from '../_shared/outbound-budget.ts';
import { blueskyProfile, fetchPicture, pictureUrl } from '../_shared/sign-in-profile.ts';

/**
 * Copies the picture a member already has at their sign-in provider into
 * their own Nolto storage, once, and only while the profile has no picture.
 * Bluesky pictures are public already. A Google picture is used only before
 * the welcome steps are finished, never for an established account.
 */
Deno.serve(postHandler(async req => {
  const { user, client } = await requireUser(req);
  if (user.app_metadata?.sign_in_picture_checked === true) return jsonResponse({ imported: false });
  const db = serviceClient(15000);
  await outboundBudget(db, 'import-sign-in-profile', user.id, 3);
  const { data: profile, error: profileError } = await db.from('profiles').select('avatar_url,deleted_at').eq('id', user.id).single();
  if (profileError || !profile || profile.deleted_at) return jsonResponse({ imported: false });
  const done = async (imported: boolean) => {
    const { error } = await db.auth.admin.updateUserById(user.id, { app_metadata: { ...user.app_metadata, sign_in_picture_checked: true } });
    if (error) console.error('Sign-in picture marker could not be saved');
    return jsonResponse({ imported });
  };
  if (profile.avatar_url) return done(false);

  let source: string | null = null;
  try {
    if (user.app_metadata?.login_provider === 'atproto') {
      const { data: identity, error } = await db.from('atproto_identities').select('did').eq('user_id', user.id).maybeSingle();
      if (error) throw error;
      if (identity?.did) source = (await blueskyProfile(identity.did)).picture;
    } else if (!user.user_metadata?.onboarding_completed_at && user.identities?.some(identity => identity.provider === 'google')) {
      source = pictureUrl('google', user.user_metadata?.picture ?? user.user_metadata?.avatar_url);
    } else return jsonResponse({ imported: false });
  } catch {
    // The provider was unreachable: leave the marker unset so a later visit tries again.
    return jsonResponse({ imported: false });
  }
  if (!source) return done(false);

  let picture: Awaited<ReturnType<typeof fetchPicture>>;
  try { picture = await fetchPicture(source); }
  catch { return jsonResponse({ imported: false }); }

  // Uploaded with the member's own session, so they own the file and can replace or delete it.
  const path = `${user.id}/avatar-${crypto.randomUUID()}.${picture.extension}`;
  const { error: uploadError } = await client.storage.from('avatars').upload(path, picture.bytes, { contentType: picture.mime, upsert: false });
  if (uploadError) return jsonResponse({ imported: false });
  const url = `${Deno.env.get('SUPABASE_URL')!.replace(/\/$/, '')}/functions/v1/public-media/avatars/${path.split('/').map(encodeURIComponent).join('/')}`;
  const { data: saved, error: saveError } = await db.from('profiles')
    .update({ avatar_url: url, updated_at: new Date().toISOString() })
    .eq('id', user.id).is('avatar_url', null).is('deleted_at', null).select('id');
  if (saveError || !saved?.length) {
    // A picture chosen in the meantime wins; remove the unused copy.
    await client.storage.from('avatars').remove([path]);
    return saveError ? jsonResponse({ imported: false }) : done(false);
  }
  return done(true);
}));
