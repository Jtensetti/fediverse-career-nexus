/**
 * Federation utilities for consistent Fediverse identity display
 */

// The canonical domain for local Nolto users
const NOLTO_DOMAIN = 'nolto.social';

/**
 * Get the Nolto instance domain for federation identity.
 * For local users, this should always be nolto.social in production.
 */
export const getNoltoInstanceDomain = (): string =>
  (import.meta.env.VITE_FEDERATION_DOMAIN || NOLTO_DOMAIN).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export const getLocalActorUrl = (username: string): string =>
  `https://${getNoltoInstanceDomain()}/functions/v1/actor/${username}`;

export const getLocalProfileUrl = (username: string): string =>
  `https://${getNoltoInstanceDomain()}/profile/${username}`;

/**
 * Format a Fediverse handle for display
 * @param username - The user's username
 * @param homeInstance - The user's home instance (for federated users)
 * @param isLocal - Whether the user is a local Nolto user
 * @returns Formatted handle like @username@nolto.social
 */
export const formatFederatedHandle = (
  username: string,
  homeInstance?: string | null,
  isLocal: boolean = true
): string => {
  if (!username) return '';
  
  // For remote/federated users, use their home instance
  if (!isLocal && homeInstance) {
    return `@${username}@${homeInstance}`;
  }
  
  // For local users, always use the Nolto domain
  return `@${username}@${getNoltoInstanceDomain()}`;
};

/** The page here for a member (`name`) or an account on another server (`name@server`). */
export const profilePath = (handle: string): string => `/profile/${encodeURIComponent(handle).replace('%40', '@')}`;

const ACCOUNT = /^@?[^@\s/]+@[^@\s/]+\.[^@\s/.]{2,}$/;
const BLUESKY = /^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
/** What a search text can point at outside Nolto: user@server, a link, or a Bluesky handle such as anna.bsky.social. */
export function networkAddress(text: string): { address: string; certain: boolean } | null {
  const address = text.trim();
  if (ACCOUNT.test(address) || /^https:\/\/\S+$/.test(address)) return { address, certain: true };
  // Any domain name can be a Bluesky handle, but "node.js" is more likely a search word: that one is only looked up on request.
  return BLUESKY.test(address) ? { address: address.replace(/^@/, ""), certain: address.endsWith(".bsky.social") } : null;
}
