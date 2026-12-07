import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createLovableAuth } from '@lovable.dev/cloud-auth-js';
import { enabledSocialProviders, socialProvidersForPage, SOCIAL_LOGIN_STORAGE, type SocialProvider } from '@/lib/socialLogin';
import { Button } from '@/components/ui/button';
import { useTranslation } from 'react-i18next';
import { ChevronRight, Loader2 } from 'lucide-react';

const PROVIDER_NAMES: Record<SocialProvider, string> = { google: 'Google', apple: 'Apple', microsoft: 'Microsoft' };

function ProviderIcon({ provider }: { provider: SocialProvider }) {
  if (provider === 'google') return <img src="/brand/google-sign-in.png" alt="" width={20} height={20} className="h-5 w-5 rounded-sm bg-white object-contain" />;
  if (provider === 'apple') return <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5"><path d="M16.8 2.1c.1 1.3-.5 2.6-1.3 3.5-.9 1-2 1.6-3.3 1.5-.2-1.2.4-2.5 1.2-3.4.9-1 2.3-1.6 3.4-1.6zM20.9 17c-.5 1.2-.7 1.7-1.3 2.7-.9 1.3-2.1 3-3.7 3-1.4 0-1.8-.9-3.7-.9s-2.3.9-3.7.9c-1.6 0-2.8-1.5-3.7-2.8C2.3 16.2 2 11.5 3.7 9c1.2-1.8 3.2-2.8 5.1-2.3 1.4.4 2.4 1 3.4 1 .9 0 2.4-.8 4-1 1.7-.2 3.4.5 4.5 1.8-4 2.2-3.4 7.3.2 8.5z" /></svg>;
  return <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5"><path d="M2 2h9.5v9.5H2zM12.5 2H22v9.5h-9.5zM2 12.5h9.5V22H2zM12.5 12.5H22V22h-9.5z" /></svg>;
}

export default function SocialSignIn({ chooser = false }: { chooser?: boolean }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { data: configured, isLoading, isError, refetch } = useQuery({
    queryKey: ['social-auth-providers'], staleTime: 60000, retry: 1,
    queryFn: async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, {
          headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY }, signal: controller.signal,
        });
        if (!response.ok) throw new Error('Sign-in settings unavailable');
        const settings = await response.json();
        if (!settings?.external || typeof settings.external !== 'object' || Array.isArray(settings.external)) {
          throw new Error('Missing provider settings');
        }
        return enabledSocialProviders(settings.external);
      } finally {
        clearTimeout(timeout);
      }
    },
  });
  const providers = socialProvidersForPage(configured, window.location.origin);
  const start = async (provider: SocialProvider) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (window.self !== window.top || !crypto.getRandomValues) throw new Error('Open sign-in in its own tab');
      const flow = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      sessionStorage.setItem(SOCIAL_LOGIN_STORAGE, JSON.stringify({ flow, createdAt: Date.now() }));
      const result = await createLovableAuth().signInWithOAuth(provider, { redirect_uri: `${window.location.origin}/auth/social/callback?flow=${flow}` });
      if (result.error || !result.redirected) throw result.error || new Error('Expected managed sign-in redirect');
    } catch { setError(t('auth.socialFailed')); setBusy(false); }
  };
  if (!chooser && !providers.length) return null;
  if (window.self !== window.top) return <a className="block text-center underline" href="https://nolto.social/auth" target="_blank" rel="noopener noreferrer">{t('auth.socialOpenNolto')}</a>;
  if (!providers.length && isLoading) return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('common.loading')}</p>;
  if (!providers.length && !isError) return null;
  return <section className="space-y-3">
    <div className={chooser ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-2'}>{providers.map(provider => <Button key={provider} type="button" variant="outline" disabled={busy} onClick={() => void start(provider)}
      className={chooser ? 'h-auto min-h-14 w-full justify-start gap-3 rounded-xl px-4 py-3 text-left whitespace-normal' : undefined}>
      {chooser && <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center text-lg font-semibold"><ProviderIcon provider={provider} /></span>}
      <span className={chooser ? 'flex-1' : undefined}>{t('auth.socialContinue', { provider: PROVIDER_NAMES[provider] })}</span>
      {chooser && <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </Button>)}</div>
    {chooser && !providers.length && isError && <p role="status" className="text-xs text-muted-foreground">{t('auth.socialUnavailable')} <button type="button" onClick={() => void refetch()} className="underline">{t('common.retry')}</button></p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}
