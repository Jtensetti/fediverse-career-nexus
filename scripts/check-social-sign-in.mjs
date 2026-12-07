import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const site = 'https://nolto.social';
const backend = JSON.parse(await readFile(new URL('../config/public-backend.json', import.meta.url), 'utf8'));
const settings = new URL('/auth/v1/settings', backend.url);
const request = (url, options = {}) => fetch(url, {
  ...options,
  headers: { 'User-Agent': 'NoltoSignInMonitor/1.0', ...options.headers },
  redirect: 'manual',
  signal: AbortSignal.timeout(30000),
});

async function check(name, run) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const start = Date.now();
    try {
      await run();
      console.log(`PASS ${name} (${Date.now() - start} ms)`);
      return;
    } catch (error) {
      console.error(`${name}, attempt ${attempt}: ${error.message}`);
      if (attempt === 2) process.exitCode = 1;
      else await delay(2000);
    }
  }
}

await Promise.all([
  check('Nolto sign-in page', async () => {
    const response = await request(site + '/auth');
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id=["']root["']/);
  }),
  check('Browser access to provider settings', async () => {
    const response = await request(settings, { method: 'OPTIONS', headers: {
      Origin: site, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'apikey',
    } });
    assert.ok(response.ok, `HTTP ${response.status}`);
    assert.ok([site, '*'].includes(response.headers.get('access-control-allow-origin')));
    assert.match(response.headers.get('access-control-allow-headers') ?? '', /\bapikey\b|\*/i);
  }),
  check('Active Google and Apple providers', async () => {
    const response = await request(settings, { headers: { Origin: site, apikey: backend.publishableKey } });
    assert.equal(response.status, 200);
    assert.ok([site, '*'].includes(response.headers.get('access-control-allow-origin')));
    const { external } = await response.json();
    assert.equal(external.google, true, 'Google is disabled');
    assert.equal(external.apple, true, 'Apple is disabled');
  }),
  ...['google', 'apple'].map(provider => check(`${provider} sign-in redirect`, async () => {
    const url = new URL('/~oauth/initiate', site);
    url.search = new URLSearchParams({ provider, redirect_uri: site + '/auth/social/callback', state: randomUUID() });
    const response = await request(url);
    assert.ok([302, 303, 307, 308].includes(response.status), `HTTP ${response.status}`);
    const destination = new URL(response.headers.get('location') ?? '', site);
    const providerOrigin = provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com';
    assert.ok(['https://oauth.lovable.app', providerOrigin].includes(destination.origin), 'Unexpected sign-in destination');
    assert.equal(destination.searchParams.has('error'), false, 'Provider returned an error');
    // Stop before the external sign-in or consent page.
    await response.body?.cancel();
  })),
]);
