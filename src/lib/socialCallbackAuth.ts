import { AuthClient } from '@supabase/supabase-js';

// On the consent return, setSession verifies the newly issued access token
// with GET /user. Bound that read and retry it once for a lost connection.
const callbackFetch: typeof fetch = async (input, init) => {
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  const url = input instanceof Request ? input.url : input.toString();
  if (method !== 'GET' || new URL(url, window.location.origin).pathname !== '/auth/v1/user') return fetch(input, init);
  const request = new Request(input, init);

  const verify = async () => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (request.signal.aborted) abort();
    request.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, 30000);
    try {
      const response = await fetch(request, { signal: controller.signal });
      // Include the small Auth JSON body in the same deadline as its headers.
      return new Response(response.body ? await response.arrayBuffer() : null, response);
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener('abort', abort);
    }
  };

  try {
    const response = await verify();
    if (response.status < 500 && response.status !== 408) return response;
    await response.body?.cancel();
  } catch (error) {
    if (request.signal.aborted) throw error;
  }
  return verify();
};

// Only a validated return reaches this client. Starting the normal app first can
// block setSession on refresh of an unrelated, expired session from this browser.
export async function verifySocialSession(tokens: { access_token: string; refresh_token: string }) {
  const backend = new URL(import.meta.env.VITE_SUPABASE_URL);
  const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const auth = new AuthClient({
    url: backend.href.replace(/\/$/, '') + '/auth/v1',
    headers: { apikey: apiKey, Authorization: 'Bearer ' + apiKey },
    storageKey: 'sb-' + backend.hostname.split('.')[0] + '-auth-token',
    persistSession: true,
    detectSessionInUrl: false,
    autoRefreshToken: false,
    skipAutoInitialize: true,
    fetch: callbackFetch,
  });
  try {
    const { data, error } = await auth.setSession(tokens);
    if (error) throw error;
    if (!data.session) throw new Error('Missing verified session');
  } finally {
    await auth.dispose();
  }
}
