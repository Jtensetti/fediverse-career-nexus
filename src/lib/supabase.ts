import { realtimeTransport } from "@/lib/realtimeTransport";
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

// On the consent return, setSession verifies the newly issued access token
// with GET /user. Bound that read and retry it once for a lost connection.
const callbackFetch: typeof fetch = async (input, init) => {
  if (window.location.pathname !== '/auth/social/callback') return fetch(input, init);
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

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  {
    global: { fetch: callbackFetch },
    realtime: { transport: realtimeTransport(import.meta.env.VITE_SUPABASE_URL, window.location.origin) },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: window.location.pathname !== '/auth/social/callback',
      // Use the SDK's lockless coordination (2.107+). Supplying a custom lock
      // would opt back into the legacy mutex path, even for a no-op callback.
    },
  },
);
