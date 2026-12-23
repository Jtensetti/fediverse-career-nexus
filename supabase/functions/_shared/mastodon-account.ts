/** Signing in with, and copying a public profile from, a Mastodon-compatible server. */
import { readJson, remoteFetch, remoteUrl } from "./remote-fetch.ts";
import { displayName } from "./sign-in-profile.ts";

export interface MastodonAccount { id: string; username: string; display_name?: string; note?: string; url: string; avatar?: string }

/** null when the server refuses the token, cannot be reached or answers with something else. */
export async function verifyCredentials(domain: string, accessToken: string): Promise<MastodonAccount | null> {
  try {
    const account = await readJson(await remoteFetch(`https://${domain}/api/v1/accounts/verify_credentials`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    }));
    return account?.id && typeof account.username === "string" && typeof account.url === "string" ? account : null;
  } catch (error) {
    console.error("Remote account lookup failed", error instanceof Error ? error.name : "Unknown error");
    return null;
  }
}

/** The other server chooses these values, so they are cleaned before they reach a Nolto profile. */
export function profileFields(account: MastodonAccount) {
  let avatar_url: string | null = null;
  try { avatar_url = remoteUrl(String(account.avatar)).href; } catch { /* Only public HTTPS images are used. */ }
  return {
    fullname: displayName(account.display_name) ?? displayName(account.username) ?? "",
    bio: String(account.note || "").slice(0, 20000).replace(/<[^<>]*>/g, "").trim(),
    avatar_url,
  };
}
