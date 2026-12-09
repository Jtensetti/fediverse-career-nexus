import assert from 'node:assert/strict';
import test from 'node:test';
import { routeMatrix } from '../deploy/matrix/routes.mjs';
import { discoverMatrix, matrixChatLink } from '../src/lib/matrixMessaging.ts';

const domain = 'nolto.test';
const api = 'https://matrix.' + domain;
const chat = 'https://chat.' + domain;
const env = { NOLTO_DOMAIN: domain, MATRIX_PUBLISHED: 'true' };
const discovery = path => new Request('https://' + domain + '/.well-known/matrix/' + path);
const noContainer = () => assert.fail('Unexpected homeserver access');

test('opening Element and addressing a Matrix user never sends recipients to another web origin', () => {
  assert.equal(matrixChatLink(chat, ' '), chat);
  for (const id of ['@alex:nolto.test', '@alice/b:another.test:8448', '@bob:[::1]:8008']) {
    const url = new URL(matrixChatLink(chat, ' ' + id + ' '));
    assert.equal(url.origin, chat);
    assert.equal(decodeURIComponent(url.hash), '#/user/' + id + '?action=chat');
    assert.equal(url.search, '');
  }
  for (const bad of ['@alex@elsewhere.test', '@alex:other.test/path', '@alex:other.test:70000', '@someone:[]',
    '@name:other.test?one=1', '@name:other.test#room', '@' + 'a'.repeat(255) + ':other.test']) {
    assert.equal(matrixChatLink(chat, bad), null);
  }
});

test('only published, first-party discovery enables the Matrix inbox option', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', (path, init) => {
    assert.equal(path, '/.well-known/matrix/client');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.redirect, 'error');
    return routeMatrix(discovery('client'), env, noContainer);
  });
  assert.equal(await discoverMatrix(domain), chat);
  fetch.mock.mockImplementation(() => routeMatrix(discovery('client'), { ...env, MATRIX_PUBLISHED: 'false' }, noContainer));
  assert.equal(await discoverMatrix(domain), null);
  for (const response of [
    new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } }),
    Response.json({ 'm.homeserver': { base_url: api }, 'social.nolto.web_client': 'https://chat.nolto.test.other.org' }),
    Response.json({ 'm.homeserver': { base_url: 'https://matrix.org' }, 'social.nolto.web_client': chat }),
  ]) {
    fetch.mock.mockImplementation(() => response);
    assert.equal(await discoverMatrix(domain), null);
  }
});

test('discovery and the Element config agree on the permanent identity and API origin', async () => {
  const server = await routeMatrix(discovery('server'), env, noContainer);
  assert.equal(server.headers.get('Access-Control-Allow-Origin'), '*');
  assert.deepEqual(await server.json(), { 'm.server': 'matrix.nolto.test:443' });
  for (const path of ['/config.json', '/config.chat.nolto.test.json']) {
    const config = await routeMatrix(new Request(chat + path), env, noContainer);
    assert.deepEqual((await config.json()).default_server_config['m.homeserver'], { base_url: api, server_name: domain });
  }
  const head = await routeMatrix(new Request(discovery('client'), { method: 'HEAD' }), env, noContainer);
  assert.equal(await head.text(), '');
});

test('only the Matrix origin reaches the API and SSO, with the original body, cookies and redirects', async () => {
  let count = 0;
  const requestedPaths = [];
  const container = () => ({ fetch: async req => {
    count++;
    const internal = new URL(req.url);
    assert.equal(internal.origin, 'http://matrix.nolto.test');
    assert.equal(req.method, 'POST');
    assert.equal(req.redirect, 'manual');
    requestedPaths.push(internal.pathname + internal.search);
    assert.equal(req.headers.get('x-forwarded-proto'), 'https');
    assert.equal(req.headers.get('x-forwarded-for'), '192.0.2.1');
    assert.equal(req.headers.get('cf-container-target-port'), null);
    assert.equal(req.headers.get('cookie'), 'oidc=state');
    assert.equal(await req.text(), 'test bytes');
    return new Response(null, { status: 302, headers: { Location: chat, 'Set-Cookie': 'oidc=; Max-Age=0' } });
  } });
  const paths = ['/_matrix/federation/v1/send/txn', '/_synapse/client/oidc/callback?state=test%2Fstate'];
  for (const path of paths) {
    const result = await routeMatrix(new Request(api + path, { method: 'POST', body: 'test bytes',
      headers: { Cookie: 'oidc=state', 'CF-Connecting-IP': '192.0.2.1', 'X-Forwarded-For': 'ignored', 'cf-container-target-port': '9000' },
    }), env, container);
    assert.equal(result.status, 302);
    assert.equal(result.headers.get('location'), chat);
    assert.equal(result.headers.get('set-cookie'), 'oidc=; Max-Age=0');
    assert.match(result.headers.get('cache-control'), /no-store/);
  }
  assert.equal(count, 2);
  assert.deepEqual(requestedPaths, paths);
  for (const target of [api + '/_synapse/admin/v1/users', api + '/', 'https://unrelated.test/_matrix/client/versions']) {
    assert.equal((await routeMatrix(new Request(target), env, noContainer)).status, 404);
  }
});
