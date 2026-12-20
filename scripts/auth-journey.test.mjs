import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
import i18next from 'i18next';
import { Trans as RealTrans } from 'react-i18next';

const dom = new JSDOM('<div id="root"></div>', { url: 'https://nolto.social/auth/signup', pretendToBeVisual: true });
for (const key of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'Node', 'NodeFilter', 'Event', 'MouseEvent', 'CustomEvent', 'MutationObserver', 'getComputedStyle', 'localStorage', 'sessionStorage', 'requestAnimationFrame', 'cancelAnimationFrame']) globalThis[key] = dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const translations = JSON.parse(readFileSync(new URL('../src/i18n/locales/sv.json', import.meta.url)));
const authI18n = i18next.createInstance();
await authI18n.init({ lng: 'sv', resources: { sv: { translation: translations } }, interpolation: { escapeValue: false } });
globalThis.authTestTranslate = (key, options) => {
  let value = key.split('.').reduce((part, name) => part?.[name], translations) ?? (typeof options === 'string' ? options : key);
  if (typeof value !== 'string') return key;
  for (const [name, replacement] of Object.entries(typeof options === 'object' ? options : {})) value = value.replaceAll('{{' + name + '}}', String(replacement));
  return value;
};
const mocks = {
  '@/lib/supabase': 'export const supabase = {functions:{invoke:(...args)=>globalThis.authTestBackend.invoke(...args)}, auth:{signInWithPassword:(...args)=>globalThis.authTestBackend.signIn(...args), verifyOtp:(...args)=>globalThis.authTestBackend.verifyOtp(...args)}, rpc: async()=>({data:true})};',
  '@/lib/socialCallbackAuth': 'export const verifySocialSession = (...args) => globalThis.authTestBackend.verifySocialSession(...args);',
  '@/contexts/AuthContext': 'export const useAuth = () => globalThis.authTestSession;',
  '@/services/social/referralService': 'export const processReferralCode = async()=>{};',
  '@/lib/appAuthorizationReturn': 'export const consumeAppAuthorization = ()=>{globalThis.authConsentReads++;return null;};',
  '@lovable.dev/cloud-auth-js': 'export const createLovableAuth = () => ({signInWithOAuth: (...args) => globalThis.authTestBackend.startOAuth(...args)});',
  '@/i18n/tx': 'export const tx = (...args) => globalThis.authTestTranslate(...args);',
  '@/components/auth/BlueskySignIn': 'export default ()=>globalThis.authTestReact.createElement("button",{type:"button","data-testid":"bluesky"},"Bluesky");',
  '@/components/common/SEOHead': 'export const SEOHead=()=>null;',
  'react-i18next': 'export const useTranslation=()=>({t:globalThis.authTestTranslate}); export const Trans=props=>globalThis.authTestRenderTrans(props);',
  'sonner': 'export const toast={error:()=>{},success:()=>{},warning:()=>{}};',
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in mocks) return { url: 'auth-mock:' + specifier, shortCircuit: true };
    if (specifier.startsWith('@/')) {
      const stem = new URL('../src/' + specifier.slice(2), import.meta.url);
      for (const suffix of ['.ts', '.tsx', '/index.ts']) if (existsSync(fileURLToPath(stem) + suffix)) return { url: stem.href + suffix, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith('auth-mock:')) return { format: 'module', source: mocks[url.slice(10)], shortCircuit: true };
    if (url.endsWith('.tsx')) return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8')
      .replaceAll('import.meta.env.VITE_SUPABASE_URL', '"https://auth.example.invalid"')
      .replaceAll('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY', '"synthetic-public-key"'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText };
    return next(url, context);
  },
});
const React = await import('react');
globalThis.authTestReact = React;
globalThis.authTestRenderTrans = props => React.createElement(RealTrans, { ...props, i18n: authI18n });
const { createRoot } = await import('react-dom/client');
const { MemoryRouter, useLocation, useNavigate } = await import('react-router-dom');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { AuthRetryableFetchError } = await import('@supabase/supabase-js');
const { default: SocialCallback } = await import('../src/pages/auth/SocialCallback.tsx');
const { default: Auth } = await import('../src/pages/auth/Auth.tsx');
const { default: AuthCallback } = await import('../src/pages/auth/AuthCallback.tsx');
const { default: AtprotoCallback } = await import('../src/pages/auth/AtprotoCallback.tsx');
const settings = globalThis.fetch = async input => {
  assert.equal(String(input), 'https://auth.example.invalid/auth/v1/settings');
  return Response.json({ external: { google: true, apple: true } });
};
let location, navigate, calls, signupResponse, signInResponse;
globalThis.authTestBackend = {
  invoke: async (name, options) => {
    calls.push({ name, body: options.body });
    return options.body.action === 'resend' ? { data: { success: true } } : signupResponse;
  },
  signIn: async body => { calls.push({ name: 'signIn', body }); return signInResponse; },
};
function Probe() { location = useLocation(); navigate = useNavigate(); return React.createElement(Auth); }
async function mount(path = '/auth/signup?ref=ABC', state = { returnTo: '/settings/apps' }) {
  calls = []; signupResponse = { data: { success: true, emailSent: true } }; signInResponse = {};
  globalThis.authConsentReads = 0;
  globalThis.authTestSession = { user: null, session: null, loading: false, mfaPending: false };
  const root = createRoot(document.getElementById('root'));
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retryDelay: 0 } } });
  const tree = () => React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: [{ pathname: path.split('?')[0], search: path.includes('?') ? '?' + path.split('?')[1] : '', state }] }, React.createElement(Probe)));
  await React.act(async () => root.render(tree()));
  return { rerender: async () => { await React.act(async () => root.render(tree())); }, unmount: async () => { await React.act(async () => root.unmount()); } };
}
async function input(id, value) {
  await React.act(async () => {
    const node = document.getElementById(id);
    assert.ok(node, id + ' should be present');
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function submitAt(id) {
  await React.act(async () => document.getElementById(id).closest('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}
async function chooseTab(name) {
  const trigger = [...document.querySelectorAll('[role="tab"]')].find(node => node.textContent === name);
  await React.act(async () => trigger.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true })));
}
async function fillSignup(username = 'new_person') {
  await input('signup-firstname', 'Test'); await input('signup-lastname', 'Person');
  await input('signup-username', username); await input('signup-email', 'new@example.test');
  await input('signup-password', 'synthetic-passphrase-123');
}

test('email method has only its own form, tabs preserve referral and return route', async t => {
  const fixture = await mount(); t.after(fixture.unmount);
  assert.ok(document.querySelector('a[href="/terms"]')?.textContent);
  assert.ok(document.querySelector('a[href="/privacy"]')?.textContent);
  assert.ok(document.getElementById('signup-email'));
  assert.equal(document.getElementById('mastodon-handle'), null);
  assert.equal(document.querySelector('[data-testid="bluesky"]'), null);
  assert.equal(document.getElementById('signup-username').required, true);
  assert.doesNotMatch(document.body.textContent, /auth\.username|optional|organisationskonto/);
  await chooseTab(translations.auth.signIn);
  assert.equal(location.pathname, '/auth/login');
  assert.equal(location.search, '?ref=ABC');
  assert.equal(location.state.returnTo, '/settings/apps');
  assert.ok(document.getElementById('signin-email'));
  await React.act(async () => navigate(-1));
  assert.equal(location.pathname, '/auth/signup');
  assert.ok(document.getElementById('signup-email'));
});

test('auth starts with five methods and exposes one chosen form at a time', async t => {
  const fixture = await mount('/auth?ref=ABC'); t.after(fixture.unmount);
  const methods = document.querySelector('section[aria-label]');
  assert.equal(methods.querySelectorAll('button').length, 5);
  assert.equal(document.querySelector('form'), null);
  const clickText = async text => React.act(async () => [...document.querySelectorAll('button')].find(button => button.textContent.includes(text)).click());
  await clickText('Mastodon');
  assert.match(location.search, /method=mastodon/);
  assert.ok(document.getElementById('mastodon-handle'));
  assert.equal(document.getElementById('signin-email'), null);
  await clickText(translations.auth.allMethods);
  assert.equal(document.querySelector('form'), null);
  await clickText(translations.auth.continueEmail);
  assert.equal(location.pathname, '/auth/login');
  assert.equal(location.search, '?ref=ABC');
  assert.equal(location.state.returnTo, '/settings/apps');
  assert.ok(document.getElementById('signin-email'));
});

test('invalid username remains visible, blocks submission and has an associated inline error', async t => {
  const fixture = await mount(); t.after(fixture.unmount);
  await fillSignup('new-person');
  assert.equal(document.getElementById('signup-username').value, 'new-person');
  await submitAt('signup-email');
  assert.equal(calls.length, 0);
  assert.equal(document.getElementById('signup-username').getAttribute('aria-invalid'), 'true');
  assert.match(document.getElementById('signup-username-status').textContent, /små bokstäver, siffror och understreck/);
  assert.equal(document.activeElement.id, 'signup-username');
  await input('signup-username', '');
  await submitAt('signup-email');
  assert.match(document.body.textContent, /Användarnamn krävs/);
  assert.equal(calls.length, 0);
});

test('successful signup keeps confirmation visible, clears password and prefills resend and sign-in', async t => {
  const fixture = await mount(); t.after(fixture.unmount);
  await fillSignup();
  await submitAt('signup-email');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.username, 'new_person');
  assert.equal(document.getElementById('signup-password'), null);
  assert.match(document.body.textContent, /Ditt konto är skapat med new@example\.test/);
  assert.equal(document.getElementById('confirmation-email').value, 'new@example.test');
  await fixture.rerender();
  assert.ok(document.getElementById('confirmation-title'));
  await submitAt('confirmation-email');
  assert.deepEqual(calls[1], { name: 'auth-signup', body: { action: 'resend', email: 'new@example.test' } });
  const signIn = [...document.querySelectorAll('button')].find(node => node.textContent === translations.auth.confirmationSignIn);
  await React.act(async () => signIn.click());
  assert.equal(location.pathname, '/auth/login');
  assert.equal(location.search, '?ref=ABC');
  assert.equal(location.state.returnTo, '/settings/apps');
  assert.equal(document.getElementById('signin-email').value, 'new@example.test');
  assert.equal(document.getElementById('signin-password').value, '');
});

test('delivery failure remains a created account and login errors stay inline', async t => {
  const fixture = await mount(); t.after(fixture.unmount);
  signupResponse = { data: { success: true, emailSent: false } };
  await fillSignup(); await submitAt('signup-email');
  assert.ok(document.getElementById('confirmation-title'));
  assert.match(document.querySelector('[role="alert"]').textContent, /mejlet kunde inte skickas/);
  const signIn = [...document.querySelectorAll('button')].find(node => node.textContent === translations.auth.confirmationSignIn);
  await React.act(async () => signIn.click());
  signInResponse = { error: { code: 'invalid_credentials', message: 'Raw provider diagnostic' } };
  await input('signin-password', 'synthetic-incorrect-password'); await submitAt('signin-email');
  assert.match(document.querySelector('[role="alert"]').textContent, /E-postadressen eller lösenordet stämmer inte/);
  assert.doesNotMatch(document.body.textContent, /Raw provider diagnostic/);
});

test('an unreachable sign-in service is named as such and keeps the typed email and password', async t => {
  const fixture = await mount('/auth/login'); t.after(fixture.unmount);
  const { AuthRetryableFetchError } = await import('@supabase/supabase-js');
  signInResponse = { error: new AuthRetryableFetchError('Raw gateway diagnostic', 504) };
  await input('signin-email', 'existing@example.test'); await input('signin-password', 'synthetic-password');
  await submitAt('signin-email');
  assert.equal(document.querySelector('[role="alert"]').textContent.includes(translations.auth.signInUnavailable), true);
  assert.equal(document.body.textContent.includes('Raw gateway diagnostic'), false);
  assert.equal(document.getElementById('signin-email').value, 'existing@example.test');
  assert.equal(document.getElementById('signin-password').value, 'synthetic-password');
  assert.equal(calls.filter(call => call.name === 'signIn').length, 1);
  signInResponse = {};
  await submitAt('signin-email');
  assert.equal(calls.filter(call => call.name === 'signIn').length, 2);
  assert.equal(document.querySelector('[role="alert"]'), null);
});

test('an unconfirmed email and an unknown sign-in failure keep their own messages', async t => {
  const fixture = await mount('/auth/login'); t.after(fixture.unmount);
  await input('signin-email', 'existing@example.test'); await input('signin-password', 'synthetic-password');
  signInResponse = { error: { code: 'email_not_confirmed', message: 'Raw provider diagnostic' } };
  await submitAt('signin-email');
  assert.equal(document.querySelector('[role="alert"]').textContent.includes(translations.auth.emailNotConfirmed), true);
  signInResponse = { error: { code: 'unexpected_failure', message: 'Raw provider diagnostic' } };
  await submitAt('signin-email');
  assert.equal(document.querySelector('[role="alert"]').textContent.includes(translations.auth.signInFailed), true);
  assert.equal(document.body.textContent.includes('Raw provider diagnostic'), false);
});

test('successful password sign-in waits for AuthProvider MFA before consuming the return route', async t => {
  const fixture = await mount('/auth/login', { returnTo: '/settings/apps' }); t.after(fixture.unmount);
  await input('signin-email', 'existing@example.test'); await input('signin-password', 'synthetic-password');
  await submitAt('signin-email');
  globalThis.authTestSession = { user: null, session: { user: { id: 'synthetic-user' } }, loading: false, mfaPending: true };
  await fixture.rerender();
  assert.equal(location.pathname, '/auth/login'); assert.equal(globalThis.authConsentReads, 0);
  globalThis.authTestSession = { user: { id: 'synthetic-user' }, session: {}, loading: false, mfaPending: false };
  await fixture.rerender();
  assert.equal(location.pathname, '/settings/apps'); assert.equal(globalThis.authConsentReads, 1);
});

test('a provider settings outage still lets a visitor start the configured Nolto sign-in', async t => {
  let attempts = 0;
  globalThis.fetch = async () => { attempts++; throw new TypeError('Network unavailable'); };
  t.after(() => { globalThis.fetch = settings; });
  const starts = [];
  globalThis.authTestBackend.startOAuth = async (...args) => { starts.push(args); return { redirected: true }; };
  const fixture = await mount('/auth'); t.after(fixture.unmount);
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.equal(attempts, 2);
  const buttons = [...document.querySelectorAll('button')];
  for (const name of ['Google', 'Apple']) assert.equal(buttons.find(button => button.textContent.includes(name))?.disabled, false);
  assert.doesNotMatch(document.body.textContent, /Microsoft|tillfälligt otillgängliga/);
  await React.act(async () => buttons.find(button => button.textContent.includes('Google')).click());
  const saved = JSON.parse(sessionStorage.getItem('nolto-social-login'));
  assert.match(saved.flow, /^[a-f0-9]{64}$/);
  assert.deepEqual(starts, [['google', { redirect_uri: 'https://nolto.social/auth/social/callback?flow=' + saved.flow }]]);
});

test('a transient session verification failure can be retried after consent in the same tab', async t => {
  const flow = 'd'.repeat(64);
  dom.reconfigure({ url: 'https://nolto.social/auth/social/callback?flow=' + flow + '#access_token=test-access&refresh_token=test-refresh' });
  sessionStorage.setItem('nolto-social-login', JSON.stringify({ flow, createdAt: Date.now() }));
  const attempts = [];
  globalThis.authTestBackend.verifySocialSession = async tokens => {
    attempts.push(tokens);
    if (attempts.length === 1) throw new AuthRetryableFetchError('offline', 0);
  };
  const root = createRoot(document.getElementById('root'));
  t.after(async () => { await React.act(async () => root.unmount()); dom.reconfigure({ url: 'https://nolto.social/auth' }); });
  const destinations = [];
  await React.act(async () => root.render(React.createElement(React.StrictMode, null,
    React.createElement(SocialCallback, { onVerified: path => destinations.push(path) }))));
  assert.equal(window.location.href, 'https://nolto.social/auth/social/callback');
  assert.equal(sessionStorage.getItem('nolto-social-login'), null);
  assert.equal(attempts.length, 1);
  assert.match(document.querySelector('[role="alert"]').textContent, /verifiera inloggningen/);
  await React.act(async () => document.querySelector('button').click());
  assert.deepEqual(destinations, ['/feed']);
  assert.deepEqual(attempts, Array(2).fill({ access_token: 'test-access', refresh_token: 'test-refresh' }));
});

// The remote provider's code is single-use. A temporary failure opening the
// Nolto session must repeat only that last step.
async function returnPage(t, component, path, { exchange, sessions }) {
  const original = globalThis.authTestBackend.invoke;
  const seen = { exchanges: [], sessions: 0 };
  globalThis.authTestBackend.invoke = async (name, options) => { seen.exchanges.push({ name, action: options.body.action }); return exchange; };
  globalThis.authTestBackend.verifyOtp = async () => ({ error: sessions[seen.sessions++] ?? null });
  globalThis.authConsentReads = 0;
  dom.reconfigure({ url: 'https://nolto.social' + path });
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await React.act(async () => root.unmount());
    globalThis.authTestBackend.invoke = original; delete globalThis.authTestBackend.verifyOtp;
    sessionStorage.clear(); dom.reconfigure({ url: 'https://nolto.social/auth' });
  });
  const url = new URL('https://nolto.social' + path);
  await React.act(async () => root.render(React.createElement(React.StrictMode, null,
    React.createElement(QueryClientProvider, { client: new QueryClient() },
      React.createElement(MemoryRouter, { initialEntries: [{ pathname: url.pathname, search: url.search }] }, React.createElement(component))))));
  await React.act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
  return seen;
}
const retryButton = () => [...document.querySelectorAll('button')].find(node => node.textContent === translations.ui.socialCallback.forsokIgen);
// Compare booleans: a failed assertion on a DOM node would print the whole tree.
const offersSessionRetry = () => document.body.textContent.includes(translations.ui.socialCallback.verificationUnavailable);
const mastodonReturn = { data: { success: true, isNewUser: false, auth: { token: 'synthetic-hash' }, profile: { username: 'synthetic', fullname: 'Synthetic Person', home_instance: 'social.example' } } };

test('Mastodon return repeats only the Nolto session step after a temporary failure', async t => {
  sessionStorage.setItem('federated_auth_state', 'synthetic-state');
  const seen = await returnPage(t, AuthCallback, '/auth/callback?code=synthetic-code&state=synthetic-state',
    { exchange: mastodonReturn, sessions: [new AuthRetryableFetchError('gateway timeout', 504)] });
  assert.equal(seen.exchanges.length, 1);
  assert.equal(seen.sessions, 1);
  assert.match(document.querySelector('[role="alert"]').textContent, /verifiera inloggningen/);
  await React.act(async () => { retryButton().click(); await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.equal(seen.exchanges.length, 1, 'the one-time code must not be sent twice');
  assert.equal(seen.sessions, 2);
  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.match(document.body.textContent, /social\.example/);
});

test('Mastodon return offers no retry when the code exchange or a rejected session fails', async t => {
  sessionStorage.setItem('federated_auth_state', 'synthetic-state');
  const seen = await returnPage(t, AuthCallback, '/auth/callback?code=synthetic-code&state=synthetic-state',
    { exchange: mastodonReturn, sessions: [{ message: 'Token has expired or is invalid', status: 403 }] });
  assert.equal(seen.sessions, 1);
  assert.equal(offersSessionRetry(), false);
  assert.equal(document.body.textContent.includes(translations.authCallback.failed), true);
  // The remaining button starts a new sign-in. It must not reuse the spent code.
  await React.act(async () => { retryButton()?.click(); await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.equal(seen.exchanges.length, 1);
  assert.equal(seen.sessions, 1);
});

test('Mastodon return does not resend the code when the exchange itself fails', async t => {
  sessionStorage.setItem('federated_auth_state', 'synthetic-state');
  const seen = await returnPage(t, AuthCallback, '/auth/callback?code=synthetic-code&state=synthetic-state',
    { exchange: { data: null, error: new Error('Function unavailable') }, sessions: [] });
  assert.equal(seen.exchanges.length, 1);
  assert.equal(seen.sessions, 0);
  assert.equal(offersSessionRetry(), false);
  assert.equal(document.body.textContent.includes(translations.authCallback.failed), true);
});

test('Bluesky return repeats only the Nolto session step after a temporary failure', async t => {
  sessionStorage.setItem('nolto_atproto_login', JSON.stringify({ proof: 'a'.repeat(64), state: 'synthetic-state', createdAt: Date.now(), link: false }));
  const seen = await returnPage(t, AtprotoCallback, '/auth/atproto/callback?state=synthetic-state&code=synthetic-code&iss=https%3A%2F%2Fbsky.social',
    { exchange: { data: { tokenHash: 'synthetic-hash' } }, sessions: [new AuthRetryableFetchError('gateway timeout', 504)] });
  assert.equal(window.location.search, '', 'the code must leave the address bar');
  assert.deepEqual(seen.exchanges, [{ name: 'atproto-auth', action: 'callback' }]);
  assert.equal(seen.sessions, 1);
  assert.match(document.querySelector('[role="alert"]').textContent, /verifiera inloggningen/);
  await React.act(async () => { retryButton().click(); await new Promise(resolve => setTimeout(resolve, 20)); });
  assert.equal(seen.exchanges.length, 1, 'the one-time code must not be sent twice');
  assert.equal(seen.sessions, 2);
  assert.equal(document.querySelector('[role="alert"]'), null);
});

test('Bluesky return asks for a new start when the session is rejected', async t => {
  sessionStorage.setItem('nolto_atproto_login', JSON.stringify({ proof: 'a'.repeat(64), state: 'synthetic-state', createdAt: Date.now(), link: false }));
  const seen = await returnPage(t, AtprotoCallback, '/auth/atproto/callback?state=synthetic-state&code=synthetic-code&iss=https%3A%2F%2Fbsky.social',
    { exchange: { data: { tokenHash: 'synthetic-hash' } }, sessions: [{ message: 'Token has expired or is invalid', status: 403 }] });
  assert.equal(seen.sessions, 1);
  assert.equal(offersSessionRetry(), false);
  assert.equal(retryButton() === undefined, true);
  assert.equal(document.querySelector('[role="alert"]').textContent, translations.bluesky.failed);
  assert.equal(document.querySelector('a[href="/auth"]') !== null, true);
});
