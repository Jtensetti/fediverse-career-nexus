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
