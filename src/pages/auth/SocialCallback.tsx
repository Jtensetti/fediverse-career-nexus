import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { takeSocialLogin } from '@/lib/socialLogin';
import { Button } from '@/components/ui/button';
import { consumeAppAuthorization } from '@/lib/appAuthorizationReturn';

import { tx } from "@/i18n/tx";
export default function SocialCallback() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'pending' | 'retry' | 'restart'>('pending');
  const pending = useRef<ReturnType<typeof takeSocialLogin> | null>(null);
  const exchange = useRef<Promise<void>>();
  useEffect(() => {
    if (status !== 'pending') return;
    let active = true;
    exchange.current ??= (async () => {
      if (!pending.current) {
        const url = new URL(window.location.href);
        window.history.replaceState(window.history.state, '', url.pathname);
        pending.current = takeSocialLogin(url, sessionStorage);
      }
      if (Date.now() > pending.current.expiresAt) throw new Error('Sign-in state expired');
      const { data, error } = await supabase.auth.setSession(pending.current.tokens);
      if (error) throw error;
      if (!data.session) throw new Error('Missing verified session');
      pending.current = null;
    })();
    exchange.current.then(() => {
      if (active) navigate(consumeAppAuthorization() || '/feed', { replace: true });
    }).catch(error => {
      if (!active) return;
      if (pending.current && Date.now() <= pending.current.expiresAt && isAuthRetryableFetchError(error)) {
        setStatus('retry');
      } else {
        pending.current = null;
        setStatus('restart');
      }
    });
    return () => { active = false; };
  }, [navigate, status]);
  const retry = () => {
    exchange.current = undefined;
    setStatus('pending');
  };
  return <main className="min-h-screen flex items-center justify-center bg-background p-5"><div className="max-w-md rounded-xl border p-6 space-y-4">
    <h1 className="text-xl font-semibold">{tx("ui.socialCallback.loggaInPaNolto")}</h1>
    {status === 'pending' && <p role="status">{tx("ui.socialCallback.slutforInloggningen")}</p>}
    {status === 'retry' && <><p role="alert">{tx("ui.socialCallback.verificationUnavailable")}</p><Button onClick={retry}>{tx("ui.socialCallback.forsokIgen")}</Button></>}
    {status === 'restart' && <><p role="alert">{tx("ui.socialCallback.inloggningenKundeInteSlutforas")}</p><Button asChild><Link to="/auth">{tx("ui.socialCallback.forsokIgen")}</Link></Button></>}
  </div></main>;
}
