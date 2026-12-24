import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.invalid/' });
for (const key of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'MouseEvent', 'MutationObserver']) globalThis[key] = dom.window[key];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const sv = JSON.parse(readFileSync(new URL('../src/i18n/locales/sv.json', import.meta.url)));
const state = globalThis.blockTest = {
  blocks: ['one', 'two'], remote: [], calls: [], refuse: false, messages: [],
  t: (key, values = {}) => (key.split('.').reduce((value, part) => value?.[part], sv) ?? key).replace(/{{(\w+)}}/g, (_, name) => values[name]),
  async rpc(name, { p_urls }) {
    assert.equal(name, 'remote_accounts');
    return { data: p_urls.map(actor_url => ({ actor_url, username: 'ada', host: 'social.example', name: 'Ada', avatar_url: null })), error: null };
  },
  async invoke(name, { body }) { state.calls.push([name, body]); state.remote = []; return { data: { success: true }, error: null }; },
  // The two tables the service reads; "two" has no visible profile.
  from(table) {
    let removing = false; const filters = {};
    const query = {
      select: () => query, neq: () => query, order: () => query, in: () => query, delete() { removing = true; return query; },
      eq(column, value) { filters[column] = value; return query; },
      then(resolve) {
        if (table === 'public_profiles') return resolve({ data: [{ id: 'one', username: 'one_user', fullname: 'Ett Namn' }], error: null });
        if (table === 'remote_blocks') return resolve({ data: state.remote.map(actor_url => ({ actor_url })), error: null });
        assert.equal(filters.blocker_id, 'me');
        if (!removing) return resolve({ data: state.blocks.map(id => ({ blocked_user_id: id })), error: null });
        if (state.refuse) return resolve({ error: new Error('refused') });
        state.blocks = state.blocks.filter(id => id !== filters.blocked_user_id);
        return resolve({ error: null });
      },
    };
    return query;
  },
};
const mocks = {
  'react-i18next': 'export const useTranslation=()=>({t:globalThis.blockTest.t});',
  'sonner': 'const add=m=>globalThis.blockTest.messages.push(m);export const toast={success:add,error:add};',
  '@/contexts/AuthContext': 'const user={id:"me"};export const useAuth=()=>({user});',
  '@/lib/supabase': 'export const supabase={from:t=>globalThis.blockTest.from(t),auth:{getUser:async()=>({data:{user:{id:"me"}}})},rpc:(...a)=>globalThis.blockTest.rpc(...a),functions:{invoke:(...a)=>globalThis.blockTest.invoke(...a)}};',
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in mocks) return { url: 'block-mock:' + specifier, shortCircuit: true };
    if (specifier.startsWith('@/')) for (const suffix of ['.ts', '.tsx']) {
      const url = new URL('../src/' + specifier.slice(2) + suffix, import.meta.url);
      if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url.startsWith('block-mock:')) return { format: 'module', source: mocks[url.slice(11)], shortCircuit: true };
    if (url.endsWith('.tsx')) return { format: 'module', shortCircuit: true, source: ts.transpileModule(readFileSync(fileURLToPath(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText };
    return next(url, context);
  },
});
const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { default: BlockedUsers } = await import('../src/components/settings/BlockedUsers.tsx');

test('a member sees who they blocked and can unblock them', async t => {
  const root = createRoot(document.getElementById('root'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  t.after(async () => { await React.act(() => root.unmount()); client.clear(); dom.window.close(); });
  const settle = () => React.act(async () => { await new Promise(resolve => setTimeout(resolve, 30)); });
  const buttons = () => [...document.querySelectorAll('button')];
  const click = async index => { await React.act(async () => buttons()[index].click()); await settle(); };
  await React.act(() => root.render(React.createElement(QueryClientProvider, { client }, React.createElement(BlockedUsers))));
  await settle();
  assert.deepEqual(buttons().map(button => button.getAttribute('aria-label')), ['Avblockera Ett Namn', 'Avblockera Okänd användare']);

  state.refuse = true;
  await click(0);
  assert.deepEqual(state.messages, [sv.ui.blockedUsers.unblockFailed]);
  assert.equal(buttons().length, 2);

  state.refuse = false;
  await click(0);
  assert.deepEqual(state.blocks, ['two']);
  assert.equal(buttons().length, 1);
  await click(0);
  assert.match(document.body.textContent, /Du har inte blockerat någon/);

  state.remote = ['https://social.example/users/ada'];
  await React.act(() => client.invalidateQueries());
  await settle();
  assert.match(document.body.textContent, /Ada @ada@social\.example/);
  await click(0);
  assert.deepEqual(state.calls, [['send-follow', { remoteActorUrl: 'https://social.example/users/ada', action: 'unblock' }]]);
  assert.match(document.body.textContent, /Du har inte blockerat någon/);
});
