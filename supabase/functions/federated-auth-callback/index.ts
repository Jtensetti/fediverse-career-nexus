import { HttpError, postHandler, requestBody, requireUser } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { remoteFetch, readJson } from "../_shared/remote-fetch.ts";
import { tokenHash, OAUTH_SCOPES } from "../_shared/oauth.ts";
import { getSiteUrl } from "../_shared/federation-urls.ts";
import { encryptToken } from "../_shared/token-encryption.ts";
import { profileFields, verifyCredentials } from "../_shared/mastodon-account.ts";

type RemoteToken = { access_token: string; refresh_token?: string; expires_in?: number };

async function exchangeCode(domain: string, params: Record<string, string>): Promise<RemoteToken> {
  try {
    const token = await readJson(await remoteFetch(`https://${domain}/oauth/token`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "authorization_code", scope: OAUTH_SCOPES, ...params }),
    }));
    if (typeof token?.access_token === "string") return token;
  } catch (error) { console.error("Token exchange failed", error instanceof Error ? error.name : "Unknown error"); }
  throw new HttpError(400, "Failed to authenticate with remote instance");
}

/** `alice` at `mastodon.social` becomes `alice_mastodon`. */
function suggestUsername(username: string, domain: string): string {
  const name = username.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 15);
  return `${name}_${domain.split(".")[0].toLowerCase().replace(/[^a-z0-9]/g, "")}`.slice(0, 24);
}

Deno.serve(postHandler(async req => {
  const { code, state, redirectUri } = await requestBody(req, 8192);
  if (typeof code !== "string" || !code || typeof state !== "string" || !state) throw new HttpError(400, "Code and state are required");
  if (!/^[a-f0-9]{64}$/.test(state)) throw new HttpError(400, "Invalid sign-in state");
  const db = serviceClient();
  // DELETE RETURNING consumes state atomically. A replay or expired state has no row.
  const { data: pending, error: stateError } = await db.from("federated_oauth_states")
    .delete().eq("state_hash", await tokenHash(state)).gt("expires_at", new Date().toISOString()).select().maybeSingle();
  if (stateError || !pending || pending.redirect_uri !== `${getSiteUrl()}/auth/callback` || redirectUri !== pending.redirect_uri) {
    throw new HttpError(400, "Sign-in expired or was already used. Start again.");
  }
  const domain: string = pending.instance_domain;
  const { data: client, error: clientError } = await db.from("oauth_clients").select("client_id, client_secret").eq("instance_domain", domain).maybeSingle();
  if (clientError) throw clientError;
  if (!client) throw new HttpError(400, "OAuth configuration not found for this instance");

  const token = await exchangeCode(domain, { code, client_id: client.client_id, client_secret: client.client_secret,
    redirect_uri: pending.redirect_uri, code_verifier: pending.code_verifier });
  const account = await verifyCredentials(domain, token.access_token);
  if (!account || account.username.toLowerCase() !== pending.username.toLowerCase()) {
    throw new HttpError(400, "Failed to verify your identity with the remote instance");
  }
  if (new URL(account.url).hostname !== domain) throw new Error("Remote account URL must belong to its OAuth issuer");
  const fields = profileFields(account);

  const { data: identity, error: lookupError } = await db.from("federated_identities")
    .select("user_id").eq("instance_domain", domain).eq("remote_account_id", String(account.id)).maybeSingle();
  if (lookupError) throw lookupError;
  if (pending.link_user_id) {
    const { user } = await requireUser(req);
    if (user.id !== pending.link_user_id) throw new Error("Original Nolto session is required to link accounts");
    if (identity && identity.user_id !== user.id) throw new Error("Mastodon account is already linked to a different Nolto account");
  }

  let profileId: string = pending.link_user_id || identity?.user_id;
  const isNewUser = !profileId;
  if (isNewUser) {
    let username = suggestUsername(account.username, domain);
    const { data: taken, error: takenError } = await db.from("public_profiles").select("id").eq("username", username).maybeSingle();
    if (takenError) throw takenError;
    if (taken) username = `${username}_${Date.now().toString(36).slice(-4)}`;
    const { data: created, error: createError } = await db.auth.admin.createUser({
      email: `${account.username}@${domain}.federated.local`,
      email_confirm: true,
      user_metadata: { federated: true, remote_instance: domain, remote_actor_url: account.url,
        remote_username: account.username, preferred_username: username, fullname: fields.fullname },
    });
    if (createError || !created.user) throw createError ?? new Error("Account was not created");
    profileId = created.user.id;
    // The database trigger creates the profile; this fills in what the other server shared.
    const { error: profileError } = await db.from("profiles").update({ username, ...fields, auth_type: "federated",
      remote_actor_url: account.url, home_instance: domain }).eq("id", profileId);
    if (profileError) throw profileError;
  }

  // The same check as Bluesky sign-in: a new session must not reopen a closed or banned account.
  const { data: profile, error: profileError } = await db.from("profiles").select("username, deleted_at").eq("id", profileId).single();
  const { data: banned, error: banError } = await db.rpc("is_user_banned", { check_user_id: profileId });
  if (profileError || banError || profile.deleted_at || banned) throw new HttpError(403, "This Nolto account is unavailable");

  if (!identity) {
    const { error: linkError } = await db.from("federated_identities")
      .insert({ instance_domain: domain, remote_account_id: String(account.id), user_id: profileId });
    if (linkError) throw linkError;
  }
  const now = new Date().toISOString();
  const { error: sessionError } = await db.from("federated_sessions").upsert({
    profile_id: profileId, remote_actor_url: account.url, remote_instance: domain,
    access_token_encrypted: await encryptToken(token.access_token),
    refresh_token_encrypted: token.refresh_token ? await encryptToken(token.refresh_token) : null,
    token_expires_at: token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null,
    last_verified_at: now, updated_at: now,
  }, { onConflict: "profile_id,remote_instance" });
  if (sessionError) throw sessionError;

  // Sign in to the existing local identity, even if its email was changed. No email is sent.
  const { data: auth, error: authError } = await db.auth.admin.getUserById(profileId);
  if (authError || !auth.user?.email) throw new Error("Local sign-in identity missing");
  const { data: link, error: linkError } = await db.auth.admin.generateLink({
    type: "magiclink", email: auth.user.email, options: { redirectTo: getSiteUrl() },
  });
  if (linkError) throw linkError;
  return jsonResponse({
    success: true, isNewUser,
    profile: { id: profileId, username: profile.username, fullname: fields.fullname, avatar_url: fields.avatar_url,
      home_instance: domain, remote_actor_url: account.url },
    auth: { token: link.properties.hashed_token, type: "magiclink" },
  });
}));
