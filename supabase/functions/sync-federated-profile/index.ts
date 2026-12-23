import { HttpError, userHandler } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { decryptToken } from "../_shared/token-encryption.ts";
import { profileFields, verifyCredentials } from "../_shared/mastodon-account.ts";

Deno.serve(userHandler(async (_req, { user }) => {
  const db = serviceClient();
  const { data: profile, error: profileError } = await db.from("public_profiles")
    .select("auth_type, home_instance").eq("id", user.id).maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new HttpError(404, "Profile not found");
  if (profile.auth_type !== "federated" || !profile.home_instance) throw new HttpError(400, "This feature is only available for federated accounts");

  const { data: session, error: sessionError } = await db.from("federated_sessions")
    .select("access_token_encrypted, remote_instance").eq("profile_id", user.id).eq("remote_instance", profile.home_instance).maybeSingle();
  if (sessionError) throw sessionError;
  if (!session) throw new HttpError(400, "No active federated session found. Please re-authenticate with your Fediverse account.");

  const account = await verifyCredentials(session.remote_instance, await decryptToken(session.access_token_encrypted));
  if (!account) throw new HttpError(400, "Failed to fetch data from your home instance. Your session may have expired.");
  const { data: identity, error: identityError } = await db.from("federated_identities").select("user_id")
    .eq("instance_domain", session.remote_instance).eq("remote_account_id", String(account.id)).eq("user_id", user.id).maybeSingle();
  if (identityError) throw identityError;
  if (!identity) throw new HttpError(403, "Remote account is not linked to this Nolto account");

  const fields = profileFields(account), now = new Date().toISOString();
  const { error: updateError } = await db.from("profiles").update({ ...fields, updated_at: now }).eq("id", user.id);
  if (updateError) throw updateError;
  const { error: verifiedError } = await db.from("federated_sessions").update({ last_verified_at: now })
    .eq("profile_id", user.id).eq("remote_instance", session.remote_instance);
  if (verifiedError) throw verifiedError;
  return jsonResponse({ success: true, profile: { displayName: fields.fullname, bio: fields.bio, avatarUrl: fields.avatar_url } });
}));
