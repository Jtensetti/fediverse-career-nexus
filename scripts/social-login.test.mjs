import test from 'node:test';
import assert from 'node:assert/strict';
import { enabledSocialProviders, socialProvidersForPage, takeSocialLogin, SOCIAL_LOGIN_STORAGE } from '../src/lib/socialLogin.ts';

test('only enabled social providers are offered with the names used by the login broker', () => {
  assert.deepEqual(enabledSocialProviders({ google: true, apple: true, azure: false }), ['google', 'apple']);
  assert.deepEqual(enabledSocialProviders({ google: true, azure: true }), ['google', 'microsoft']);
  assert.deepEqual(enabledSocialProviders({ microsoft: true, azure: false }), ['microsoft']);
  assert.deepEqual(enabledSocialProviders({ microsoft: false, azure: true }), []);
  assert.deepEqual(enabledSocialProviders({ azure: 'true', google: false }), []);
  assert.deepEqual(enabledSocialProviders(null), []);
});

test('Nolto offers its managed providers during discovery failures and respects confirmed settings', () => {
  const origin = 'https://nolto.social';
  assert.deepEqual(socialProvidersForPage(undefined, origin), ['google', 'apple']);
  assert.deepEqual(socialProvidersForPage([], origin), []);
  assert.deepEqual(socialProvidersForPage(['apple'], origin), ['apple']);
  assert.deepEqual(socialProvidersForPage(undefined, 'https://self-hosted.example'), []);
});

test('managed sign-in callback requires the starting tab, fresh state and an unambiguous token pair', () => {
  const now = 1000000, flow = 'a'.repeat(64), raw = JSON.stringify({ flow, createdAt: now });
  const storage = new Map([[SOCIAL_LOGIN_STORAGE, raw]]);
  const tab = { getItem: key => storage.get(key) ?? null, removeItem: key => storage.delete(key) };
  const url = (state, hash) => new URL('https://nolto.social/auth/social/callback?flow=' + state + hash);
  const returned = url(flow, '#access_token=test-access&refresh_token=test-refresh');
  assert.throws(() => takeSocialLogin(url('b'.repeat(64), returned.hash), tab, now));
  assert.equal(storage.get(SOCIAL_LOGIN_STORAGE), raw);
  assert.deepEqual(takeSocialLogin(returned, tab, now), {
    tokens: { access_token: 'test-access', refresh_token: 'test-refresh' }, expiresAt: now + 900000,
  });
  assert.throws(() => takeSocialLogin(returned, tab, now));
  for (const [saved, state, hash, at] of [
    [null, flow, '#access_token=x&refresh_token=y', now],
    [raw, 'b'.repeat(64), '#access_token=x&refresh_token=y', now],
    [raw, flow, '#access_token=x&refresh_token=y', now + 900001],
    [raw, flow, '#access_token=x&refresh_token=y', now - 1],
    [raw, flow, '#access_token=x&access_token=z&refresh_token=y', now],
    [raw, flow, '#access_token=x&refresh_token=y&error=denied', now],
    [raw, flow + '&flow=' + flow, '#access_token=x&refresh_token=y', now],
  ]) {
    storage.set(SOCIAL_LOGIN_STORAGE, saved);
    assert.throws(() => takeSocialLogin(url(state, hash), tab, at));
  }
});
