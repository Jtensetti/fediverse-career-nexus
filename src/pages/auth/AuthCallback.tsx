import { userFacingErrorMessage } from '@/lib/userFacingError';
import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { supabase } from "@/lib/supabase";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { tx } from "@/i18n/tx";
import { toast } from "sonner";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SEOHead } from "@/components/common/SEOHead";
import { consumeAppAuthorization } from '@/lib/appAuthorizationReturn';

type CallbackStatus = 'processing' | 'success' | 'retry' | 'error';

export default function AuthCallback() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState<CallbackStatus>('processing');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [profile, setProfile] = useState<any>(null);
  const exchange = useRef<Promise<{ data: any; error: any }> | null>(null);
  const verification = useRef<Promise<{ error: any }> | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let navigateTimer: number | undefined;
    let cancelled = false;

    const processCallback = async () => {
      const code = searchParams.get('code');
      const state = searchParams.get('state');
      const error = searchParams.get('error');
      const errorDescription = searchParams.get('error_description');

      if (error) {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(errorDescription || `${error}`);
        return;
      }

      if (!code || !state) {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(t("authCallback.invalidParams"));
        return;
      }

      try {
        const expectedState = sessionStorage.getItem('federated_auth_state');
        if (!expectedState || state !== expectedState) throw new Error(t("authCallback.invalidParams"));
        const redirectUri = sessionStorage.getItem('federated_auth_redirect') || `${window.location.origin}/auth/callback`;


        exchange.current ??= supabase.functions.invoke('federated-auth-callback', { body: { code, state, redirectUri } });
        const response = await exchange.current;

        if (response.error) {
          throw new Error(t("authCallback.failed"));
        }

        const { success, error: callbackError, profile: userProfile, auth, isNewUser } = response.data;

        if (callbackError || !success) {
          throw new Error(callbackError || t("authCallback.failed"));
        }

        if (cancelled) return;
        setProfile(userProfile);

        if (auth?.token) {
          // The remote code above is exchanged once. Only opening the Nolto
          // session is repeated when the service is briefly unreachable.
          verification.current ??= supabase.auth.verifyOtp({
            token_hash: auth.token,
            type: 'magiclink'
          });
          const { error: verifyError } = await verification.current;

          if (verifyError) {
            if (isAuthRetryableFetchError(verifyError)) {
              if (!cancelled) setStatus('retry');
              return;
            }
            throw new Error(t("authCallback.failed"));
          }
        } else {
          throw new Error(t("authCallback.failed"));
        }

        if (cancelled) return;
        sessionStorage.removeItem('federated_auth_state');
        sessionStorage.removeItem('federated_auth_redirect');
        setStatus('success');

        if (isNewUser) {
          toast.success(t("authCallback.welcome"));
        } else {
          toast.success(t('reviewUI.welcomeName', { name: userProfile.fullname || userProfile.username }));
        }

        navigateTimer = window.setTimeout(() => {
          if (!cancelled) navigate(consumeAppAuthorization() || '/', { replace: true });
        }, 2000);

      } catch (error: any) {
        if (cancelled) return;
        setStatus('error');
        setErrorMessage(userFacingErrorMessage(error, "authCallback.failed"));
      }
    };

    processCallback();

    return () => {
      cancelled = true;
      if (navigateTimer !== undefined) window.clearTimeout(navigateTimer);
    };
  }, [searchParams, navigate, t, attempt]);

  const retry = () => {
    verification.current = null;
    setStatus('processing');
    setAttempt(count => count + 1);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background py-12 px-4">
      <SEOHead title={t("authCallback.title")} description={t("authCallback.processingDesc")} />
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          {status === 'processing' && (
            <>
              <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto mb-4" />
              <CardTitle>{t("authCallback.processing")}</CardTitle>
              <CardDescription>{t("authCallback.processingDesc")}</CardDescription>
            </>
          )}
          
          {status === 'success' && (
            <>
              <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto mb-4" />
              <CardTitle>{t("authCallback.welcome")}</CardTitle>
              <CardDescription>
                {t("authCallback.authenticatedVia")} {profile?.home_instance}
              </CardDescription>
            </>
          )}
          
          {status === 'retry' && (
            <>
              <CardTitle>{t("authCallback.title")}</CardTitle>
              <CardDescription role="alert">{tx("ui.socialCallback.verificationUnavailable")}</CardDescription>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
              <CardTitle>{t("authCallback.failed")}</CardTitle>
              <CardDescription className="text-destructive">{errorMessage}</CardDescription>
            </>
          )}
        </CardHeader>

        {status === 'success' && profile && (
          <CardContent className="text-center">
            <div className="flex items-center justify-center gap-3 p-4 bg-muted rounded-lg">
              <Avatar className="h-12 w-12">
                <AvatarImage src={profile.avatar_url || undefined} alt={profile.username} />
                <AvatarFallback>{profile.username}</AvatarFallback>
              </Avatar>
              <div className="text-left">
                <p className="font-medium">{profile.fullname}</p>
                <p className="text-sm text-muted-foreground">@{profile.username}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground mt-4">{t("authCallback.redirecting")}</p>
          </CardContent>
        )}

        {status === 'retry' && (
          <CardContent className="text-center">
            <Button onClick={retry} className="w-full">{tx("ui.socialCallback.forsokIgen")}</Button>
          </CardContent>
        )}

        {status === 'error' && (
          <CardContent className="text-center space-y-4">
            <Button onClick={() => navigate('/auth', { replace: true })} className="w-full">
              {t("authCallback.tryAgain")}
            </Button>
            <Button variant="outline" onClick={() => navigate('/', { replace: true })} className="w-full">
              {t("authCallback.goHome")}
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
