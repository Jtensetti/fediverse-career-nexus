import { strict as assert } from 'node:assert';
import { localObjectId, objectAddress, reactionActivity, resolveAddresses } from '../functions/_shared/federated-interactions.ts';
import { localActivity, localObject, PUBLIC } from '../functions/_shared/local-content.ts';
import { blueskyResource } from '../functions/lookup-remote-actor/bluesky.ts';
const id = '55555555-0001-4000-8000-000000000001';

Deno.test('federated reactions identify the exact canonical object and Undo embeds the original Like', () => {
  Deno.env.set('FEDERATION_DOMAIN', 'nolto.social');
  assert.equal(localObjectId(`https://nolto.social/functions/v1/objects/${id}`), id);
  for (const url of [`https://evil.example/functions/v1/objects/${id}`, `https://nolto.social/other/${id}`, `https://evil@nolto.social/functions/v1/objects/${id}`, `https://nolto.social/functions/v1/objects/${id}?extra=1`]) assert.equal(localObjectId(url), null);
  const snapshot = { reaction_id: id, target_id: id, remote_object_id: 'https://mastodon.example/users/alice/statuses/123', target_remote: true, target_actor_url: 'https://mastodon.example/users/alice', target_username: 'alice' };
  const like = reactionActivity('bob', snapshot), undo = reactionActivity('bob', snapshot, true);
  assert.equal(like.object, snapshot.remote_object_id); assert.deepEqual(undo.object, like);
  assert.deepEqual(like.to, [snapshot.target_actor_url]);
  assert.throws(() => objectAddress({ id, remote_object_id: 'http://localhost/private' }));
});

const ALICE = 'https://mastodon.example/users/alice', OWN = 'https://nolto.social/functions/v1/';
const followers = `${OWN}followers/bob`;
/** Alice's post, her account, and the members and remote accounts that a text may name. */
const db = { rpc: (name: string) => { assert.equal(name, 'get_poll_results'); return Promise.resolve({ data: [{ option_index: 0, vote_count: 3, voters_count: 4 }, { option_index: 1, vote_count: 1, voters_count: 4 }], error: null }); }, from: (table: string) => {
  assert.ok(['actors', 'ap_objects'].includes(table));
  let names: string[] = [];
  const result = { select: () => result, eq: () => result, in: (_: string, values: string[]) => { names = values; return result; },
    maybeSingle: () => Promise.resolve({ data: { id, remote_object_id: 'https://mastodon.example/notes/123', attributed_to: 'actor' } }),
    single: () => Promise.resolve({ data: { is_remote: true, remote_actor_url: ALICE, preferred_username: 'alice' } }),
    then: (done: (value: unknown) => void) => done({ data: names.filter(name => name === 'ann').map(preferred_username => ({ preferred_username })), error: null }) };
  return result; } } as unknown as Parameters<typeof resolveAddresses>[0];
const find = (username: string, host: string) => Promise.resolve(username === 'cleo.example.com' && host === 'bsky.brid.gy' ? 'https://bsky.brid.gy/ap/did:plc:x' : null);
const NEW = '55555555-0002-4000-8000-000000000002';
// deno-lint-ignore no-explicit-any
const resolve = (content: any, type = 'Note') => { Deno.env.set('FEDERATION_DOMAIN', 'nolto.social'); return resolveAddresses(db, { id: NEW, type, content, published_at: '2026-12-01T00:00:00Z' }, find); };

Deno.test('a reply is addressed to the remote author by mention, which is what notifies them', async () => {
  const content = { type: 'Note', content: 'Reply', inReplyTo: id, rootPost: id };
  const output = localObject(await resolve(content), 'bob');
  assert.equal(output.inReplyTo, 'https://mastodon.example/notes/123'); assert.equal(output.rootPost, undefined);
  assert.deepEqual(output.cc, [followers, ALICE]);
  assert.deepEqual(output.tag, [{ type: 'Mention', href: ALICE, name: '@alice@mastodon.example' }]);
  assert.equal(content.inReplyTo, id);
});

Deno.test('text becomes safe HTML with working links, and only people who exist are named', async () => {
  const output = localObject(await resolve({ type: 'Note', cc: ['https://victim.example/users/x'], tag: [{ type: 'Mention', href: 'https://victim.example/users/x', name: '@x' }],
    content: 'Hi @ann, @cleo.example.com@bsky.brid.gy, @nobody@evil.example & me@mail.example <script>\nSee (https://a.example/?q=1&b="x). #Jobb #jobb' }), 'bob');
  assert.equal(output.content, '<p>Hi <span class="h-card"><a href="https://nolto.social/profile/ann" class="u-url mention">@ann</a></span>, '
    + '<span class="h-card"><a href="https://bsky.brid.gy/ap/did:plc:x" class="u-url mention">@cleo.example.com@bsky.brid.gy</a></span>, @nobody@evil.example &amp; me@mail.example &lt;script&gt;<br>'
    + 'See (<a href="https://a.example/?q=1&amp;b=">https://a.example/?q=1&amp;b=</a>&quot;x). '
    + '<a href="https://nolto.social/search?q=%23Jobb" class="mention hashtag" rel="tag">#Jobb</a> <a href="https://nolto.social/search?q=%23jobb" class="mention hashtag" rel="tag">#jobb</a></p>');
  assert.deepEqual(output.cc, [followers, `${OWN}actor/ann`, 'https://bsky.brid.gy/ap/did:plc:x']);
  assert.deepEqual((output.tag as { name: string }[]).map(tag => tag.name), ['@ann', '@cleo.example.com@bsky.brid.gy', '#jobb']);
});

Deno.test('event announcements keep their simple markup, and edited replies their text', async () => {
  const event = localObject(await resolve({ type: 'Note', content: '<strong>A &amp; B</strong><br><a href="https://nolto.social/events/1">https://nolto.social/events/1</a><img src=x onerror=1>' }), 'bob');
  assert.equal(event.content, '<p><strong>A &amp; B</strong><br><a href="https://nolto.social/events/1">https://nolto.social/events/1</a>&lt;img src=x onerror=1&gt;</p>');
  assert.equal(localObject(await resolve({ type: 'Note', content: { type: 'Note', content: 'edited' } }), 'bob').content, '<p>edited</p>');
});

Deno.test('a repost is an Announce that can be undone; with a comment it is a quote', async () => {
  const target = 'https://mastodon.example/notes/123';
  const bare = await resolve({ type: 'Announce', object: { id, content: 'copy' }, to: [PUBLIC], isQuoteRepost: true }, 'Announce');
  const announce = localActivity(bare, 'bob');
  assert.deepEqual([announce.type, announce.id, announce.object, announce.to, announce.cc], ['Announce', `${OWN}activities/${NEW}`, target, [PUBLIC], [followers, ALICE]]);
  const undo = localActivity(bare, 'bob', 'Delete', id);
  assert.deepEqual([undo.type, undo.id, undo.object.id, undo.object.type], ['Undo', `${OWN}activities/${id}`, announce.id, 'Announce']);
  const quote = localActivity(await resolve({ type: 'Announce', content: 'Read <this>', object: { id } }, 'Announce'), 'bob');
  assert.equal(quote.type, 'Create'); assert.equal(quote.object.type, 'Note'); assert.equal(quote.object.quoteUrl, target); assert.equal(quote.object.object, undefined);
  assert.equal(quote.object.content, `<p>Read &lt;this&gt;</p><p class="quote-inline">RE: <a href="${target}">${target}</a></p>`);
  const removed = localActivity(await resolve({ type: 'Announce', content: '-', object: { id } }, 'Announce'), 'bob', 'Delete', id);
  assert.deepEqual([removed.type, removed.object], ['Delete', { id: `${OWN}objects/${NEW}`, type: 'Tombstone', formerType: 'Note' }]);
});

Deno.test('a poll stays a poll with HTML text and the current number of votes', async () => {
  const replies = { type: 'Collection', totalItems: 0 };
  const output = localObject(await resolve({ type: 'Question', content: 'Tea <or> cake?', endTime: '2026-12-31T00:00:00Z', votersCount: 0, oneOf: [{ type: 'Note', name: 'Tea', replies }, { type: 'Note', name: 'Cake', replies }] }, 'Create'), 'bob');
  assert.equal(output.type, 'Question'); assert.equal(output.content, '<p>Tea &lt;or&gt; cake?</p>'); assert.equal(output.votersCount, 4);
  assert.deepEqual((output.oneOf as { name: string; replies: { totalItems: number } }[]).map(option => [option.name, option.replies.totalItems]), [['Tea', 3], ['Cake', 1]]);
});

Deno.test('Bluesky handles and addresses are found through the bridge', () => {
  assert.equal(blueskyResource('Jay.bsky.team'), 'jay.bsky.team@bsky.brid.gy');
  assert.equal(blueskyResource('https://bsky.app/profile/jay.bsky.team'), 'jay.bsky.team@bsky.brid.gy');
  assert.equal(blueskyResource('https://bsky.app/profile/did:plc:abc'), 'https://bsky.brid.gy/ap/did:plc:abc');
  assert.equal(blueskyResource('https://bsky.app/profile/jay.bsky.team/post/3l6o'), 'https://fed.brid.gy/r/https://bsky.app/profile/jay.bsky.team/post/3l6o');
  for (const other of ['alice', 'alice@mastodon.example', 'https://mastodon.example/@alice', 'https://bsky.app/search?q=x', '1.2.3.4']) assert.equal(blueskyResource(other), null, other);
});
