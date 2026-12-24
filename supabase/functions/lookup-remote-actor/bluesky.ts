/**
 * People and posts on Bluesky are reached through Bridgy Fed, an independent bridge between the two networks.
 * Returns their address there, or null when the text is not a Bluesky address.
 */
export function blueskyResource(text: string): string | null {
  const handle = "(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z][a-z0-9-]*[a-z0-9]";
  if (new RegExp(`^${handle}$`, "i").test(text)) return `${text.toLowerCase()}@bsky.brid.gy`;
  const [, account, post] = new RegExp(`^https://bsky\\.app/profile/(${handle}|did:[a-z]+:[a-zA-Z0-9.:_-]+)(/post/[a-z0-9]+)?/?$`, "i").exec(text) ?? [];
  if (!account) return null;
  if (post) return `https://fed.brid.gy/r/https://bsky.app/profile/${account}${post}`;
  return account.startsWith("did:") ? `https://bsky.brid.gy/ap/${account}` : `${account.toLowerCase()}@bsky.brid.gy`;
}
