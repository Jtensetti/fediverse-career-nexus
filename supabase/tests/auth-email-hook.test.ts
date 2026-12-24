import assert from 'node:assert/strict';

const KEY = 'synthetic-key';
let handler: (request: Request) => Promise<Response>;
const original = { serve: Deno.serve, get: Deno.env.get, fetch: globalThis.fetch };
Deno.serve = ((next: typeof handler) => { handler = next; return {}; }) as typeof Deno.serve;
Deno.env.get = (name: string) => ({ LOVABLE_API_KEY: KEY } as Record<string, string>)[name];
try { await import('../functions/auth-email-hook/index.ts'); } finally { Deno.serve = original.serve; Deno.env.get = original.get; }

const link = 'https://backend.example/auth/v1/verify?token=abc&type=x';
async function deliver(action_type: string, secret = KEY) {
  const body = JSON.stringify({ version: '1', type: 'auth', run_id: 'run', data: {
    action_type, email: 'user@example.test', old_email: 'old@example.test', new_email: 'new@example.test', url: link, token: '123456' } });
  const timestamp = String(Date.now()), encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${body}`))), byte => byte.toString(16).padStart(2, '0')).join('');
  const sent: { to: string; from: string; html: string; text: string }[] = [];
  // Nothing leaves the test: the only outgoing requests are the provider's, answered here.
  globalThis.fetch = ((_: unknown, init: RequestInit) => {
    const message = JSON.parse(String(init.body));
    if (!message.html) return Promise.resolve(new Response(null, { status: 404 }));
    sent.push(message);
    return Promise.resolve(Response.json({ success: true }));
  }) as typeof fetch;
  try {
    const response = await handler(new Request('https://backend.example/functions/v1/auth-email-hook', {
      method: 'POST', body, headers: { 'x-lovable-timestamp': timestamp, 'x-lovable-signature': `sha256=${signature}` } }));
    await response.body?.cancel();
    return { status: response.status, sent };
  } finally { globalThis.fetch = original.fetch; }
}

Deno.test('every account email is rendered and carries its link or code', async () => {
  for (const type of ['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'reauthentication']) {
    const { status, sent: [message, ...more] } = await deliver(type);
    assert.equal(status, 200, type);
    assert.equal(more.length, 0);
    assert.equal(message.to, 'user@example.test');
    const secret = type === 'reauthentication' ? '123456' : link;
    assert.ok(message.text.includes(secret), type);
    assert.ok(message.html.includes(secret.replace('&', '&amp;')), type);
    assert.ok(!/undefined|\[object/.test(message.html + message.text), type);
  }
});

Deno.test('a request that the account service did not sign sends nothing', async () => {
  const { status, sent } = await deliver('recovery', 'someone-else');
  assert.equal(status, 401);
  assert.equal(sent.length, 0);
});
