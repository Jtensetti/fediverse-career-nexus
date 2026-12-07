export const SOCIAL_LOGIN_STORAGE = 'nolto-social-login';

const socialProviders = ['google', 'apple', 'microsoft'] as const;
export type SocialProvider = typeof socialProviders[number];

// These public sites use Nolto's managed broker even when the separate
// provider-settings request is unavailable. Other installations need discovery.
const managedOrigins = new Set([
  'https://nolto.social', 'https://www.nolto.social', 'https://fediverse-career-newest.lovable.app',
]);

export function socialProvidersForPage(configured: SocialProvider[] | undefined, origin: string): SocialProvider[] {
  return configured ?? (managedOrigins.has(origin) ? ['google', 'apple'] : []);
}

export function enabledSocialProviders(external?: Record<string, unknown> | null): SocialProvider[] {
  return socialProviders.filter(provider => {
    // Supabase names the Microsoft provider azure. The Lovable broker accepts microsoft.
    const enabled = provider === 'microsoft' ? external?.microsoft ?? external?.azure : external?.[provider];
    return enabled === true;
  });
}

export function takeSocialLogin(url: URL, storage: Pick<Storage, 'getItem' | 'removeItem'>, now = Date.now()) {
  const raw = storage.getItem(SOCIAL_LOGIN_STORAGE);
  const flow = url.searchParams.get('flow');
  if (!raw || !flow || url.searchParams.getAll('flow').length !== 1) throw new Error('Sign-in state missing');
  const saved = JSON.parse(raw) as { flow?: string; createdAt?: number };
  if (!/^[a-f0-9]{64}$/.test(flow) || saved?.flow !== flow) throw new Error('Sign-in state mismatched');
  // An old return must leave a newer sign-in in this tab intact.
  storage.removeItem(SOCIAL_LOGIN_STORAGE);
  if (typeof saved.createdAt !== 'number' || !Number.isFinite(saved.createdAt)) throw new Error('Invalid sign-in time');
  const expiresAt = saved.createdAt + 15 * 60 * 1000;
  if (now < saved.createdAt || now > expiresAt) throw new Error('Sign-in state expired');
  const params = new URLSearchParams(url.hash.slice(1));
  const access_token = params.get('access_token'), refresh_token = params.get('refresh_token');
  if (url.searchParams.has('error') || params.has('error') || !access_token || !refresh_token || access_token.length > 16384 || refresh_token.length > 16384 || params.getAll('access_token').length !== 1 || params.getAll('refresh_token').length !== 1) throw new Error('Sign-in failed');
  return { tokens: { access_token, refresh_token }, expiresAt };
}
