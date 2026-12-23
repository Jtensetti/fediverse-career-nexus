// Mastodon sign-in with fake Auth, REST, DNS and remote server. No network, no email.
import { strict as assert } from 'node:assert';
import { isPublicAddress } from '../functions/_shared/remote-fetch.ts';
import { profileFields } from '../functions/_shared/mastodon-account.ts';

const BACKEND = 'https://backend.example', MEMBER = '11111111-1111-4111-8111-111111111111', STATE = 'a'.repeat(64);
const original = { serve: Deno.serve, get: Deno.env.get, fetch: globalThis.fetch, dns: Deno.resolveDns, error: console.error };
const environment = (name: string) => ({ SUPABASE_URL: BACKEND, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  SITE_URL: 'https://site.example', TOKEN_ENCRYPTION_KEY: 'test-only-key-with-32-characters!' }[name] ?? original.get.call(Deno.env, name));
let handler!: (req: Request) => Promise<Response>;
Deno.env.get = environment;
Deno.serve = ((next: typeof handler) => { handler = next; return {}; }) as typeof Deno.serve;
try { await import('../functions/federated-auth-callback/index.ts'); } finally { Deno.serve = original.serve; Deno.env.get = original.get; }

async function signIn(member: { banned?: boolean; deleted?: boolean }) {
  const calls: string[] = [];
  Deno.env.get = environment;
  Deno.resolveDns = ((_host: string, type: string) => Promise.resolve(type === 'A' ? ['1.1.1.1'] : [])) as typeof Deno.resolveDns;
  console.error = () => {};
  globalThis.fetch = (input, init) => {
    const req = new Request(input, init), url = new URL(req.url), path = url.pathname.replace('/rest/v1/', '');
    if (url.origin === BACKEND) calls.push(path);
    const answers: Record<string, unknown> = {
      'https://peer.example/oauth/token': { access_token: 'remote-token' },
      'https://peer.example/api/v1/accounts/verify_credentials': { id: '7', username: 'alice', url: 'https://peer.example/@alice', avatar: 'https://peer.example/a.png' },
      federated_oauth_states: { instance_domain: 'peer.example', username: 'alice', redirect_uri: 'https://site.example/auth/callback', code_verifier: 'v', link_user_id: null },
      oauth_clients: { client_id: 'c', client_secret: 's' }, federated_identities: { user_id: MEMBER }, federated_sessions: null,
      profiles: { username: 'alice_peer', deleted_at: member.deleted ? '2026-12-01T00:00:00Z' : null }, public_profiles: { username: 'alice_peer' },
      'rpc/is_user_banned': !!member.banned, [`/auth/v1/admin/users/${MEMBER}`]: { id: MEMBER, email: 'alice@example.invalid' },
      '/auth/v1/admin/generate_link': { id: MEMBER, action_link: `${BACKEND}/verify?token=hashed&type=magiclink`, hashed_token: 'hashed', verification_type: 'magiclink' },
    };
    const key = url.origin === BACKEND ? path : url.href;
    if (!(key in answers)) throw new Error(`Unexpected request ${req.method} ${req.url}`);
    return Promise.resolve(Response.json(answers[key]));
  };
  try {
    const response = await handler(new Request(`${BACKEND}/functions/v1/federated-auth-callback`, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'code', state: STATE, redirectUri: 'https://site.example/auth/callback' }) }));
    return { status: response.status, body: await response.json(), signedIn: calls.includes('/auth/v1/admin/generate_link') };
  } finally {
    globalThis.fetch = original.fetch; Deno.resolveDns = original.dns; Deno.env.get = original.get; console.error = original.error;
  }
}

Deno.test('a linked Mastodon account signs in to the existing member', async () => {
  const result = await signIn({});
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.auth, { token: 'hashed', type: 'magiclink' });
  assert.equal(result.body.isNewUser, false);
});

Deno.test('Mastodon sign-in does not reopen a banned or deleted account', async () => {
  for (const member of [{ banned: true }, { deleted: true }]) {
    const result = await signIn(member);
    assert.equal(result.status, 403);
    assert.equal(result.signedIn, false);
  }
});

Deno.test('a remote profile is cleaned before it is stored', () => {
  const account = { id: '7', username: 'alice', url: 'https://peer.example/@alice' };
  assert.deepEqual(profileFields({ ...account, display_name: 'Al\u202eice', note: '<p>Hej <b>du</b></p>', avatar: 'http://127.0.0.1/a.png' }),
    { fullname: 'Alice', bio: 'Hej du', avatar_url: null });
  assert.deepEqual(profileFields({ ...account, avatar: 'https://cdn.example/a.png' }), { fullname: 'alice', bio: '', avatar_url: 'https://cdn.example/a.png' });
});

Deno.test('tunnel addresses that can carry a private IPv4 address are refused in every spelling', () => {
  for (const address of ['2001::1', '2001:0:7f00:1::', '2001:0000:7f00:1::', '2002:7f00:1::', '2001:db8::1', '2001:0db8::1', '::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  for (const address of ['2001:4860:4860::8888', '2606:4700:4700::1111', '2a00:1450::1']) assert.equal(isPublicAddress(address), true, address);
});
