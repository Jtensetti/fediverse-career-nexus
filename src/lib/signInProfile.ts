type SignInUser = {
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
} | null | undefined;

/**
 * Whether to ask the server, once, to copy the member's provider picture.
 * Bluesky pictures are public already. A Google picture is offered only
 * before the welcome steps are finished, never to an established account.
 */
export function wantsSignInPicture(user: SignInUser): boolean {
  if (!user || user.app_metadata?.sign_in_picture_checked === true) return false;
  if (user.app_metadata?.login_provider === 'atproto') return true;
  const providers = user.app_metadata?.providers;
  return Array.isArray(providers) && providers.includes('google')
    && typeof user.user_metadata?.picture === 'string' && !user.user_metadata?.onboarding_completed_at;
}
