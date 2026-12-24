// Runs the deployed inbox and delivery worker with real signatures against a small in-memory
// stand-in for the database API. No network is used; an unexpected request fails the test.
import { strict as assert } from 'node:assert';
import { generateRsaKeyPair, parseSignatureHeader, pemToPublicKeyBuffer, signRequest } from '../functions/_shared/http-signature.ts';

const BACKEND = 'https://backend.example', PUBLIC = 'https://www.w3.org/ns/activitystreams#Public';
const ALICE = 'https://peer.example/users/alice', MALLORY = 'https://evil.example/users/mallory', BLOCKED = 'https://blocked.example/users/x';
const MOVED = 'https://new.example/users/alice', TRAP = 'https://evil.example/users/trap', GONE = 'https://peer.example/users/gone';
// Like GoToSocial: a key address of its own, and accounts shown only to signed requests.
const SECURE = 'https://secure.example/users/sam', SECURE_KEY = `${SECURE}/main-key`;
const local = (name: string) => `https://nolto.social/functions/v1/actor/${name}`;
const keys = await generateRsaKeyPair();
const publicKey = await crypto.subtle.importKey('spki', pemToPublicKeyBuffer(keys.publicKey), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
// Real columns of the table that the code once read a missing column from.
const CACHE_COLUMNS = ['id', 'actor_url', 'actor_data', 'created_at', 'expires_at', 'hit_count', 'last_accessed_at'];

function store() {
  const tables: Record<string, Row[]> = {
    actors: ['ann', 'ben'].map(name => ({ id: `${name}-actor`, user_id: `${name}-user`, preferred_username: name, is_remote: false,
      status: 'active', manually_approves_followers: false, private_key: keys.privateKey, public_key: keys.publicKey })),
    public_profiles: ['ann', 'ben'].map(name => ({ id: `${name}-user`, username: name })),
    profiles: ['ann', 'ben'].map(name => ({ id: `${name}-user`, deleted_at: null })),
    blocked_domains: [{ host: 'blocked.example', status: 'blocked' }],
  };
  const likes: Row[] = [], votes: Row[] = [], notices: Row[] = [], forgotten: string[] = [];
  let failing = '', next = 0;
  const table = (name: string) => tables[name] ??= [];
  const error = (status: number, code: string, message: string) => Response.json({ code, message, details: null, hint: null }, { status });
  const read = (row: Row, path: string) => path.split(/->>?/).reduce((value, key) => value?.[key], row);
  const matches = (row: Row, params: URLSearchParams) => [...params].every(([column, filter]) => {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(column)) return true;
    const [, operator, operand] = /^(\w+)\.(.*)$/s.exec(filter)!, value = read(row, column);
    if (operator === 'eq') return String(value) === operand;
    if (operator === 'is') return String(value ?? null) === operand;
    if (operator === 'in') return operand.slice(1, -1).split(',').map(item => item.replace(/^"|"$/g, '')).includes(String(value));
    if (operator === 'cs') return JSON.parse(operand).object.id === value?.object?.id;
    throw new Error(`Unexpected filter ${column}=${filter}`);
  });
  const respond = (rows: Row[], req: Request) => {
    if (!req.headers.get('accept')?.includes('pgrst.object')) return Response.json(rows, { headers: { 'content-range': `0-${rows.length}/${rows.length}` } });
    return rows.length === 1 ? Response.json(rows[0]) : error(406, 'PGRST116', 'Not one row');
  };
  const rpc: Record<string, (args: Row) => unknown> = {
    mastodon_rate_limit: () => true, instance_auto_blocked: () => false, record_instance_offense: () => false, actor_id_to_partition_key: () => 3,
    record_remote_like: args => { likes.push(args); return null; }, undo_remote_interaction: () => null, privacy_object_is_active: () => true,
    record_remote_vote: args => { votes.push(args); return true; },
    notify_remote: args => { notices.push(args); return null; }, forget_remote_actor: args => { forgotten.push(args.p_url); return null; }, find_remote_account: () => null,
    claim_federation_items: args => table('federation_queue_partitioned').filter(item => item.status === 'pending' && item.partition_key === args.p_partition),
  };
  async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url), name = url.pathname.replace('/rest/v1/', '');
    if (name.startsWith('rpc/')) return Response.json(rpc[name.slice(4)](await req.json()));
    if (name === failing) return error(500, 'XX000', 'database unavailable');
    const body = ['POST', 'PATCH'].includes(req.method) ? await req.json() : null, rows = table(name);
    const used = [...(url.searchParams.get('select') ?? '').split(','), ...[body ?? {}].flat().flatMap(Object.keys)].map(column => column.trim()).filter(column => column && column !== '*');
    if (name === 'remote_actors_cache' && used.some(column => !CACHE_COLUMNS.includes(column))) return error(400, '42703', 'column does not exist');
    if (req.method === 'POST') {
      const conflict = url.searchParams.get('on_conflict')?.split(',') ?? (name === 'remote_actors_cache' ? ['actor_url'] : []);
      const written: Row[] = [];
      for (const item of [body].flat()) {
        const existing = conflict.length ? rows.find(row => conflict.every(column => row[column] === item[column])) : undefined;
        if (existing && req.headers.get('prefer')?.includes('ignore-duplicates')) continue;
        if (existing && !url.searchParams.has('on_conflict')) return error(409, '23505', 'duplicate key');
        if (existing) { Object.assign(existing, item); written.push(existing); continue; }
        const row = { id: `row-${++next}`, created_at: new Date().toISOString(), deleted_at: null, moderation_status: 'published', ...item };
        rows.push(row); written.push(row);
      }
      return respond(written, req);
    }
    const hits = rows.filter(row => matches(row, url.searchParams));
    if (req.method === 'DELETE') tables[name] = rows.filter(row => !hits.includes(row));
    if (req.method === 'PATCH') for (const row of hits) Object.assign(row, body);
    if (name === 'outgoing_follows') return respond(hits.map(row => ({ ...row, actors: tables.actors.find(actor => actor.id === row.local_actor_id) })), req);
    return respond(hits, req);
  }
  return { table, likes, votes, notices, forgotten, handle, fail: (name: string) => { failing = name; } };
}

type Handler = (request: Request) => Promise<Response>;
const handlers: Handler[] = [], original = { serve: Deno.serve, get: Deno.env.get, fetch: globalThis.fetch, dns: Deno.resolveDns, error: console.error, warn: console.warn };
const environment = (name: string) => ({ SUPABASE_URL: BACKEND, SUPABASE_SERVICE_ROLE_KEY: 'test-service', FEDERATION_DOMAIN: 'nolto.social' }[name] ?? original.get.call(Deno.env, name));
Deno.env.get = environment;
Deno.serve = ((handler: Handler) => { handlers.push(handler); return {}; }) as typeof Deno.serve;
try { await import('../functions/inbox/index.ts'); await import('../functions/federation/index.ts'); }
finally { Deno.serve = original.serve; Deno.env.get = original.get; }
const [inbox, worker] = handlers;

type State = ReturnType<typeof store> & { send: (activity: Row, path?: string, keyId?: string) => Promise<number>; delivered: { inbox: string; activity: Row }[]; fetched: string[] };
function scenario(name: string, run: (state: State) => Promise<void>) {
  Deno.test(name, async () => {
    const state = { ...store(), delivered: [], fetched: [] } as unknown as State;
    state.send = async (activity, path = '', keyId = `${activity.actor}#main-key`) => {
      const url = `https://nolto.social/functions/v1/inbox${path}`, body = JSON.stringify(activity), headers = new Headers();
      await signRequest(url, 'POST', headers, body, keys.privateKey, keyId);
      const response = await inbox(new Request(url, { method: 'POST', headers, body }));
      await response.body?.cancel();
      return response.status;
    };
    const extra: Record<string, Row> = { [MOVED]: { alsoKnownAs: [ALICE] }, [TRAP]: { alsoKnownAs: `${ALICE}-somebody-else` } };
    Deno.env.get = environment;
    Deno.resolveDns = ((_host: string, type: string) => Promise.resolve(type === 'A' ? ['1.1.1.1'] : [])) as typeof Deno.resolveDns;
    console.error = console.warn = () => {};
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init), url = req.url;
      if (url.startsWith(BACKEND)) return state.handle(req);
      if ([ALICE, MALLORY, BLOCKED, MOVED, TRAP].includes(url)) {
        state.fetched.push(url);
        return Response.json({ id: url, inbox: `${url}/inbox`, publicKey: { id: `${url}#main-key`, owner: url, publicKeyPem: keys.publicKey }, ...extra[url] });
      }
      if (url === GONE) return new Response(null, { status: 410 });
      if (url === note(7).id) return Response.json({ ...note(7), published: '2999-01-01T00:00:00Z' });
      if (url === 'https://peer.example/forged') return Response.json({ ...note(8), attributedTo: MALLORY });
      if (url === 'https://peer.example/private') return Response.json({ ...note(9), to: [`${ALICE}/followers`] });
      if (url === SECURE) {
        const signature = parseSignatureHeader(req.headers.get('signature') ?? '');
        state.fetched.push(signature?.keyId ?? 'unsigned');
        if (!signature) return new Response(null, { status: 401 });
        assert.equal(signature.headers, '(request-target) host date');
        const text = `(request-target): get /users/sam\nhost: secure.example\ndate: ${req.headers.get('date')}`;
        assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, Uint8Array.from(atob(signature.signature), c => c.charCodeAt(0)), new TextEncoder().encode(text)));
        return Response.json({ id: SECURE, inbox: `${SECURE}/inbox`, publicKey: { id: SECURE_KEY, owner: SECURE, publicKeyPem: keys.publicKey } });
      }
      if (url.endsWith('/inbox')) { state.delivered.push({ inbox: url, activity: await req.json() }); return new Response(null, { status: 202 }); }
      throw new Error(`Unexpected outbound request ${url}`);
    };
    try { await run(state); }
    finally { globalThis.fetch = original.fetch; Deno.resolveDns = original.dns; Deno.env.get = original.get; console.error = original.error; console.warn = original.warn; }
  });
}

const follow = (n: number, target = 'ann') => ({ id: `https://peer.example/follows/${n}`, type: 'Follow', actor: ALICE, object: local(target) });
const note = (n: number, content = 'hej') => ({ type: 'Note', id: `https://peer.example/notes/${n}`, attributedTo: ALICE, to: [PUBLIC], content });
const create = (n: number) => ({ id: `https://peer.example/creates/${n}`, type: 'Create', actor: ALICE, to: [PUBLIC], object: note(n) });

scenario('an incoming follow is stored, answered and may be repeated', async state => {
  assert.equal(await state.send(follow(1), '/ann'), 202);
  assert.equal(await state.send(follow(2)), 202);
  assert.deepEqual(state.table('actor_followers').map(row => [row.local_actor_id, row.follower_actor_url, row.status]), [['ann-actor', ALICE, 'accepted']]);
  assert.deepEqual(state.table('federation_queue_partitioned').map(row => row.activity.type), ['Accept', 'Accept']);
  assert.deepEqual(state.notices[0], { p_actor_url: ALICE, p_type: 'follow', p_local_actor_id: 'ann-actor' });
});

scenario("one server cannot use up another server's activity id", async state => {
  await state.send(create(1), '/ann');
  const id = 'https://peer.example/deletes/1';
  assert.equal(await state.send({ id, type: 'Announce', actor: MALLORY, object: note(1).id }, '/ann'), 403);
  assert.equal(await state.send({ id, type: 'Listen', actor: MALLORY, object: 'x' }, '/ann'), 202);
  assert.equal(await state.send({ id, type: 'Delete', actor: ALICE, object: note(1).id }, '/ann'), 202);
  assert.equal(state.table('ap_objects').find(row => row.remote_object_id === note(1).id)?.type, 'Tombstone');
});

scenario('nothing from a blocked server is stored, and an unreadable block list refuses the delivery', async state => {
  const spam = { id: 'https://blocked.example/1', type: 'Listen', actor: BLOCKED, object: 'spam' };
  assert.equal(await state.send(spam, '/ann'), 403);
  state.fail('blocked_actors');
  assert.equal(await state.send(create(1), '/ann'), 500);
  assert.equal(state.table('activities').length + state.table('inbox_items').length + state.table('ap_objects').length, 0);
});

scenario('a report from another server reaches staff and never the reported member', async state => {
  const objects = [local('ann'), ...Array.from({ length: 50 }, (_, n) => `https://nolto.social/x/${n}`)];
  assert.equal(await state.send({ id: 'https://peer.example/flags/1', type: 'Flag', actor: ALICE, content: 'secret '.repeat(1000), object: objects }, '/ann'), 202);
  const [alert] = state.table('federation_alerts');
  assert.match(alert.message, /secret/);
  assert.equal(alert.metadata.objects.length, 20);
  assert.equal(alert.metadata.reason.length, 2000);
  assert.equal(state.table('inbox_items').length, 0);
  assert.deepEqual(state.table('activities').map(row => row.actor_id), [null]);
});

scenario('a block ends only the relationship with the account it names', async state => {
  for (const id of ['ann-actor', 'ben-actor']) {
    state.table('outgoing_follows').push({ local_actor_id: id, remote_actor_url: ALICE, status: 'accepted' });
    state.table('actor_followers').push({ local_actor_id: id, follower_actor_url: ALICE, status: 'accepted' });
  }
  assert.equal(await state.send({ id: 'https://peer.example/blocks/1', type: 'Block', actor: ALICE, object: local('ann') }), 202);
  for (const table of ['outgoing_follows', 'actor_followers']) assert.deepEqual(state.table(table).map(row => row.local_actor_id), ['ben-actor']);
});

scenario('a move needs an exact alias, then followers here follow the new account once', async state => {
  state.table('outgoing_follows').push({ local_actor_id: 'ann-actor', remote_actor_url: ALICE, status: 'accepted' });
  const move = (n: number, target: string) => ({ id: `https://peer.example/moves/${n}`, type: 'Move', actor: ALICE, object: ALICE, target });
  await state.send(move(1, TRAP), '/ann');
  assert.equal(state.table('outgoing_follows').length, 1);
  for (const n of [2, 3]) assert.equal(await state.send(move(n, MOVED), '/ann'), 202);
  assert.equal(state.table('outgoing_follows').filter(row => row.remote_actor_url === MOVED).length, 1);
  assert.equal(state.table('federation_queue_partitioned').length, 1);
  assert.equal(state.table('notifications').length, 1);
});

scenario('likes are recorded without a feed row, and a boost points at the stored post', async state => {
  await state.send(create(1), '/ann');
  const target = state.table('ap_objects')[0];
  assert.equal(await state.send({ id: 'https://evil.example/likes/1', type: 'Like', actor: MALLORY, object: note(1).id }, '/ann'), 202);
  assert.deepEqual(state.likes.map(like => like.p_target_id), [target.id]);
  assert.equal(await state.send({ id: 'https://evil.example/boosts/1', type: 'Announce', actor: MALLORY, to: [PUBLIC], object: { id: note(1).id, content: 'made up' } }, '/ann'), 202);
  // Only the row id is stored: what the reposting server claims about the post is not to be trusted.
  assert.deepEqual(state.table('ap_objects').find(row => row.type === 'Announce')?.content.object, { id: target.id });
  assert.deepEqual(state.notices.map(notice => [notice.p_type, notice.p_object_id]), [['create', target.id], ['like', target.id], ['boost', target.id]]);
  assert.equal(state.table('ap_objects').some(row => row.type === 'Like'), false);
});

scenario('a boost of an unknown post brings the post from its own server, and a private boost is not shown', async state => {
  const boost = (n: number, object: string, to = [PUBLIC]) => ({ id: `https://evil.example/boosts/${n}`, type: 'Announce', actor: MALLORY, to, object });
  assert.equal(await state.send(boost(1, note(7).id, [`${MALLORY}/followers`]), '/ann'), 202);
  assert.equal(await state.send(boost(2, 'https://peer.example/forged'), '/ann'), 202);
  assert.equal(await state.send(boost(3, 'https://peer.example/private'), '/ann'), 202);
  assert.equal(state.table('ap_objects').length, 0);
  assert.equal(await state.send(boost(4, note(7).id), '/ann'), 202);
  const [post, announce] = state.table('ap_objects');
  assert.deepEqual([post.remote_object_id, post.content.content, announce.content.object.id], [note(7).id, 'hej', post.id]);
  assert.deepEqual(state.table('actors').filter(row => row.is_remote).map(row => row.remote_actor_url), [ALICE, MALLORY]);
  assert.ok(Date.parse(post.published_at) <= Date.now(), 'a post dated in the future does not stay on top');
});

scenario('a like that names only the post reaches its author through the shared inbox', async state => {
  const id = '55555555-0001-4000-8000-000000000001';
  state.table('ap_objects').push({ id, attributed_to: 'ben-actor', type: 'Note', content: {}, moderation_status: 'published', deleted_at: null });
  assert.equal(await state.send({ id: 'https://peer.example/likes/9', type: 'Like', actor: ALICE, object: `https://nolto.social/functions/v1/objects/${id}` }), 202);
  assert.deepEqual(state.likes.map(like => like.p_target_id), [id]);
  assert.deepEqual(state.table('activities').map(row => row.actor_id), ['ben-actor']);
});

scenario('a follow from someone the member blocked is refused', async state => {
  state.table('remote_blocks').push({ id: 'block', user_id: 'ann-user', actor_url: ALICE });
  assert.equal(await state.send(follow(1)), 202);
  assert.deepEqual([state.table('actor_followers').length, state.notices.length], [0, 0]);
  assert.deepEqual(state.table('federation_queue_partitioned').map(row => row.activity.type), ['Reject']);
});

scenario('a deleted account is forgotten when its server confirms it, and unknown ones cost nothing', async state => {
  const gone = (actor: string) => ({ id: `${actor}#delete`, type: 'Delete', actor, object: actor, to: [PUBLIC] });
  assert.equal(await state.send(gone(GONE)), 202);
  assert.deepEqual(state.fetched, []);
  state.table('actors').push({ id: 'gone-row', is_remote: true, remote_actor_url: GONE });
  assert.equal(await state.send(gone(GONE)), 202);
  assert.deepEqual(state.forgotten, [GONE]);
  // An account that still exists has to sign its own deletion.
  state.table('actors').push({ id: 'alice-row', is_remote: true, remote_actor_url: ALICE });
  assert.equal(await state.send(gone(ALICE), '', `${MALLORY}#main-key`), 401);
  assert.equal(await state.send(gone(ALICE)), 202);
  assert.deepEqual(state.forgotten, [GONE, ALICE]);
});

scenario('an author can withdraw a post that nobody here follows them for', async state => {
  state.table('actors').push({ id: 'alice-row', is_remote: true, remote_actor_url: ALICE });
  state.table('ap_objects').push({ id: 'post', type: 'Note', remote_object_id: note(1).id, attributed_to: 'alice-row', content: note(1) });
  assert.equal(await state.send({ id: 'https://peer.example/deletes/9', type: 'Delete', actor: ALICE, object: note(1).id, to: [PUBLIC] }), 202);
  assert.equal(state.table('ap_objects')[0].type, 'Tombstone');
  assert.equal(state.table('inbox_items').length, 0);
});

scenario('posts must be public and belong to the sender', async state => {
  assert.equal(await state.send({ ...create(1), to: [], object: { ...note(1), to: [] } }, '/ann'), 422);
  assert.equal(await state.send({ ...create(1), id: 'https://evil.example/1', actor: MALLORY }, '/ann'), 403);
  assert.equal(await state.send(follow(1), '/nobody'), 404);
  assert.equal(state.table('ap_objects').length, 0);
});

scenario('a vote is counted, not published, and never stored where the poll owner can see who voted', async state => {
  const poll = '55555555-0001-4000-8000-000000000001', id = `${ALICE}#votes/1`;
  const vote = { id: `${id}/activity`, type: 'Create', actor: ALICE, to: [local('ben')],
    object: { type: 'Note', id, name: 'Yes', attributedTo: ALICE, to: [local('ben')], inReplyTo: `https://nolto.social/functions/v1/objects/${poll}` } };
  assert.equal(await state.send(vote), 202);
  assert.deepEqual(state.votes, [{ p_poll_id: poll, p_actor_url: ALICE, p_option: 'Yes' }]);
  assert.equal(state.table('activities').length + state.table('inbox_items').length + state.table('ap_objects').length + state.notices.length, 0);
  assert.equal(await state.send({ ...vote, id: 'https://evil.example/1', actor: MALLORY }), 403);
  // A private message is still refused, also when it answers a poll.
  assert.equal(await state.send({ ...vote, id: `${id}/2`, object: { ...vote.object, content: 'psst' } }), 422);
  assert.equal(state.votes.length, 1);
});

scenario("a member's vote reaches the poll's author and nobody else", async state => {
  state.table('actor_followers').push({ local_actor_id: 'ann-actor', follower_actor_url: MALLORY, status: 'accepted' });
  const snapshot = { vote_id: 'v1', poll: note(3).id, author: ALICE, option: 'Tea & cake' };
  state.table('federation_queue_partitioned').push({ id: 'item', actor_id: 'ann-actor', activity: { type: 'Create', interaction: 'vote', snapshot }, status: 'pending', partition_key: 3, attempts: 0, created_at: '2026-12-01' });
  await (await worker(new Request(`${BACKEND}/functions/v1/federation`, { method: 'POST', headers: { authorization: 'Bearer test-service' }, body: '{}' }))).body?.cancel();
  const id = `${local('ann')}#votes/v1`;
  assert.deepEqual(state.delivered, [{ inbox: `${ALICE}/inbox`, activity: { '@context': 'https://www.w3.org/ns/activitystreams', type: 'Create', id: `${id}/activity`, actor: local('ann'), to: [ALICE], cc: [],
    object: { id, type: 'Note', name: 'Tea & cake', attributedTo: local('ann'), inReplyTo: note(3).id, to: [ALICE], cc: [] } } }]);
});

scenario('queued posts are delivered, and a follower address is looked up once a day', async state => {
  state.table('actor_followers').push({ local_actor_id: 'ann-actor', follower_actor_url: ALICE, status: 'accepted' });
  const run = (authorization = 'Bearer test-service') => worker(new Request(`${BACKEND}/functions/v1/federation`, { method: 'POST', headers: { authorization }, body: '{"limit":5}' }));
  for (const n of [1, 2]) {
    const activity = { type: 'Announce', id: `https://nolto.social/functions/v1/activities/${n}`, actor: local('ann'), object: note(n).id, to: [PUBLIC] };
    state.table('federation_queue_partitioned').push({ id: `item-${n}`, actor_id: 'ann-actor', activity, status: 'pending', partition_key: 3, attempts: 0, created_at: `2026-12-0${n}` });
    assert.equal((await run()).status, 200);
  }
  assert.deepEqual(state.table('federation_queue_partitioned').map(row => row.status), ['processed', 'processed']);
  assert.deepEqual(state.delivered.map(item => item.inbox), [`${ALICE}/inbox`, `${ALICE}/inbox`]);
  assert.deepEqual(state.fetched, [ALICE]);
  assert.equal((await run('Bearer someone-else')).status, 401);
});

scenario('a server that answers only signed requests can follow, be answered and report', async state => {
  const activity = { id: 'https://secure.example/follows/1', type: 'Follow', actor: SECURE, object: local('ann') };
  assert.equal(await state.send(activity, '', SECURE_KEY), 202);
  assert.deepEqual(new Set(state.fetched), new Set(['unsigned', `${local('ann')}#main-key`]));
  assert.deepEqual(state.table('actor_followers').map(row => row.follower_actor_url), [SECURE]);
  state.table('remote_actors_cache').length = 0;
  Object.assign(state.table('federation_queue_partitioned')[0], { attempts: 0, partition_key: 3 });
  await (await worker(new Request(`${BACKEND}/functions/v1/federation`, { method: 'POST', headers: { authorization: 'Bearer test-service' }, body: '{}' }))).body?.cancel();
  assert.deepEqual(state.delivered.map(item => [item.inbox, item.activity.type]), [[`${SECURE}/inbox`, 'Accept']]);
  assert.equal(await state.send({ id: 'https://secure.example/flags/1', type: 'Flag', actor: SECURE, content: 'spam', object: [local('ben')] }, '', SECURE_KEY), 202);
  assert.equal(state.table('federation_alerts').length, 1);
  assert.deepEqual(state.table('activities').map(row => row.actor_id), ['ann-actor', null]);
});

scenario('an account can only sign with the key it names itself', async state => {
  for (const [n, key] of [`${SECURE}/other-key`, 'https://secure.example/users/eve/main-key', `${MALLORY}#main-key`, 'not a url'].entries()) {
    assert.equal(await state.send({ id: `https://secure.example/follows/${n}`, type: 'Follow', actor: SECURE, object: local('ann') }, '/ann', key), 401, key);
  }
  assert.equal(await state.send(follow(9), '/ann', `${MALLORY}#main-key`), 401);
  assert.equal(state.table('actor_followers').length, 0);
});
