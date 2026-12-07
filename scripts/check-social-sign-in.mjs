import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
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

async function check(name, run, maxLatencyMs = Infinity) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const start = Date.now();
    try {
      await run();
      const elapsed = Date.now() - start;
      if (elapsed > maxLatencyMs) {
        console.error(`SLOW ${name} (${elapsed} ms, budget ${maxLatencyMs} ms)`);
        process.exitCode = 1;
      } else {
        console.log(`PASS ${name} (${elapsed} ms)`);
      }
      return;
    } catch (error) {
      console.error(`${name}, attempt ${attempt}: ${error.message}`);
      // A retry can document recovery, but cannot undo the wait users just saw.
      if (attempt === 2 || Date.now() - start > maxLatencyMs) process.exitCode = 1;
      if (attempt === 1) await delay(2000);
    }
  }
}

await Promise.all([
  check('Nolto sign-in page', async () => {
    const response = await request(site + '/auth');
    assert.equal(response.status, 200);
    assert.match(await response.text(), /id=["']root["']/);
  }, 15000),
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
  check('Public database read', async () => {
    // The sign-in page reads site alerts. A zero-row query exercises PostgREST
    // and its database connection without collecting any records.
    const url = new URL('/rest/v1/site_alerts?select=id&limit=0', backend.url);
    const response = await request(url, { headers: { Origin: site, apikey: backend.publishableKey } });
    assert.equal(response.status, 200);
    const rows = await response.json();
    assert.ok(Array.isArray(rows) && rows.length === 0, 'Expected an empty database result');
  }, 15000),
  ...['google', 'apple'].map(provider => check(`${provider} sign-in redirect`, async () => {
    const callback = new URL('/auth/social/callback', site);
    callback.searchParams.set('flow', randomBytes(32).toString('hex'));
    const state = randomBytes(16).toString('hex');
    const url = new URL('/~oauth/initiate', site);
    url.search = new URLSearchParams({ provider, redirect_uri: callback.href, state });
    const response = await request(url);
    assert.ok([302, 303, 307, 308].includes(response.status), `HTTP ${response.status}`);
    const destination = new URL(response.headers.get('location') ?? '', site);
    const providerOrigin = provider === 'google' ? 'https://accounts.google.com' : 'https://appleid.apple.com';
    assert.ok(['https://oauth.lovable.app', providerOrigin].includes(destination.origin), 'Unexpected sign-in destination');
    assert.equal(destination.searchParams.has('error'), false, 'Provider returned an error');
    if (destination.origin === 'https://oauth.lovable.app') {
      assert.ok(destination.searchParams.get('redirect_uri') === callback.href, 'Broker lost the per-tab return address');
      assert.ok(destination.searchParams.get('state') === state, 'Broker lost the request state');
    }
    // Stop before the external sign-in or consent page.
    await response.body?.cancel();
  })),
]);
