import { linkRemoteReply, localObjectId, resolveKnownObject } from '../_shared/federated-interactions.ts';
import { buildActivityId, buildActorUrl, functionPath, isLocalUrl } from '../_shared/federation-urls.ts';
import { fetchActorAs, fetchPublicKey, verifySignature } from '../_shared/http-signature.ts';
import { jsonResponse, serviceClient } from '../_shared/local-actor.ts';
import { CONTEXT, PUBLIC } from '../_shared/local-content.ts';
import { outboundBudget, requestAddress } from '../_shared/outbound-budget.ts';
import { cacheRemoteActor, remoteActorId } from '../_shared/remote-actors.ts';
import { readBody } from '../_shared/remote-fetch.ts';
import { HttpError, postHandler } from '../_shared/user-auth.ts';

const db = serviceClient();
const MAX_BYTES = 1024 * 1024;
const OBJECT_TYPES = ['Note', 'Article', 'Question'];
const ACTOR_TYPES = ['Person', 'Service', 'Application', 'Organization', 'Group'];
// Large servers are only flagged for moderators, never auto-blocked.
const PROTECTED_HOSTS = new Set(['mastodon.social', 'mastodon.online', 'mstdn.social', 'fosstodon.org', 'hachyderm.io', 'infosec.exchange', 'mas.to', 'mastodon.world', 'social.vivaldi.net', 'threads.net', 'bsky.brid.gy', 'pixelfed.social', 'lemmy.world']);

// deno-lint-ignore no-explicit-any
type Activity = { id: string; type: string; actor: string } & Record<string, any>;
type Handler = (activity: Activity, recipientId: string) => Promise<void>;

const check = <T extends { error: unknown }>(result: T): T => { if (result.error) throw result.error; return result; };
const idOf = (value: unknown): string | undefined => {
  const id = typeof value === 'string' ? value : (value as { id?: unknown } | null)?.id;
  return typeof id === 'string' ? id : undefined;
};
const strings = (...values: unknown[]) => values.flat().filter((value): value is string => typeof value === 'string');
const requireSameOrigin = (id: string, activity: Activity) => {
  if (!URL.canParse(id) || new URL(id).origin !== new URL(activity.actor).origin) throw new HttpError(403, 'The identifier does not belong to the sender');
};

/** Counts verified behaviour per server: over the threshold within 10 minutes it is
 * blocked for 24 h, then 7 days. A failing counter never blocks the request. */
async function instanceOffense(host: string, reason: string, threshold: number) {
  const { error } = await db.rpc('record_instance_offense', { p_host: host, p_reason: reason, p_threshold: threshold, p_protected: PROTECTED_HOSTS.has(host) });
  if (error) console.error('Instance offense counter unavailable');
}

function logRequest(remoteHost: string, requestPath: string) {
  const saved = db.from('federation_request_logs').insert({ remote_host: remoteHost, endpoint: 'inbox', request_path: requestPath, request_id: crypto.randomUUID() })
    .then(({ error }) => { if (error) console.error('Failed to log federation request'); });
  (globalThis as { EdgeRuntime?: { waitUntil(promise: PromiseLike<void>): void } }).EdgeRuntime?.waitUntil(saved);
}

/** /inbox/<username>: the actor that the address names. */
async function namedRecipient(username: string): Promise<string> {
  const { data: profile } = check(await db.from('public_profiles').select('id').eq('username', username).maybeSingle());
  if (!profile) throw new HttpError(404, 'User not found');
  const { data: actor } = check(await db.from('actors').select('id').eq('user_id', profile.id).eq('is_remote', false).eq('status', 'active').maybeSingle());
  if (!actor) throw new HttpError(404, 'Actor not found');
  return actor.id;
}

/** /inbox: servers deliver a shared activity once, so the first concerned local actor stands for all. */
async function sharedRecipient(activity: Activity): Promise<string | null> {
  const answer = ['Accept', 'Reject'].includes(activity.type);
  const audience = strings(
    ['Follow', 'Block', 'Flag'].includes(activity.type) ? [activity.object].flat().map(idOf) : undefined,
    answer ? activity.object?.actor : undefined, activity.to, activity.cc);
  const names = audience.filter(isLocalUrl).map(address => address.match(/\/functions\/v1\/actor\/([^/?#]+)/)?.[1])
    .filter((name): name is string => !!name).slice(0, 50);
  if (names.length) {
    const { data } = check(await db.from('actors').select('id,preferred_username').in('preferred_username', names).eq('is_remote', false).eq('status', 'active'));
    const known = new Map((data || []).map(actor => [actor.preferred_username, actor.id]));
    const name = names.find(name => known.has(name));
    if (name) return known.get(name);
  }
  const follows = () => db.from('outgoing_follows').select('local_actor_id').eq('remote_actor_url', activity.actor);
  if (answer) {
    const { data } = check(await follows().eq('follow_activity_id', idOf(activity.object) || '').limit(1).maybeSingle());
    if (data) return data.local_actor_id;
  }
  // Public posts are normally addressed to the sender's followers collection.
  const { data } = check(await follows().eq('status', 'accepted').limit(1).maybeSingle());
  return data?.local_actor_id ?? null;
}

async function isBlocked(table: 'blocked_domains' | 'blocked_actors', column: string, value: string) {
  const { data } = check(await db.from(table).select('status').eq(column, value).maybeSingle());
  return data?.status === 'blocked';
}

const audit = async (activity: Activity, recipientId: string, fields: Record<string, unknown> = {}) => {
  check(await db.from('inbox_items').insert({ recipient_id: recipientId, sender: activity.actor, activity_type: activity.type, content: activity, ...fields }));
};

async function enqueue(actorId: string, activity: Record<string, unknown>) {
  const { data: partition } = check(await db.rpc('actor_id_to_partition_key', { actor_uuid: actorId }));
  check(await db.from('federation_queue_partitioned').insert({ actor_id: actorId, activity, status: 'pending', partition_key: partition }));
}

async function localActor(id: string) {
  const { data, error } = await db.from('actors').select('user_id,preferred_username,manually_approves_followers').eq('id', id).single();
  if (error) throw error;
  return data;
}

const follow: Handler = async (activity, recipientId) => {
  const actor = await localActor(recipientId);
  const actorUrl = buildActorUrl(actor.preferred_username);
  if (idOf(activity.object) !== actorUrl) throw new HttpError(400, 'Follow target mismatch');
  await cacheRemoteActor(db, activity.actor, await fetchActorAs(recipientId, activity.actor));
  check(await db.from('actor_followers').upsert({
    local_actor_id: recipientId, follower_actor_url: activity.actor, follow_activity_id: activity.id,
    status: actor.manually_approves_followers ? 'pending' : 'accepted',
  }, { onConflict: 'local_actor_id,follower_actor_url' }));
  if (actor.manually_approves_followers) {
    if (actor.user_id) check(await db.from('notifications').insert({
      type: 'follow_request', recipient_id: actor.user_id, object_id: activity.actor, object_type: 'actor',
      content: `${activity.actor} requests to follow you`, read: false,
    }));
    return;
  }
  await enqueue(recipientId, {
    '@context': CONTEXT, type: 'Accept', id: buildActivityId(), actor: actorUrl,
    to: activity.actor, object: activity, published: new Date().toISOString(),
  });
};

const settleFollow = (status: 'accepted' | 'rejected'): Handler => async (activity, recipientId) => {
  const followId = idOf(activity.object);
  if (!followId) throw new HttpError(400, 'Missing Follow id');
  check(await db.from('outgoing_follows').update({ status })
    .eq('local_actor_id', recipientId).eq('remote_actor_url', activity.actor).eq('follow_activity_id', followId));
};

const undo: Handler = async (activity, recipientId) => {
  const { object } = activity;
  if (typeof object !== 'string' && object?.actor !== activity.actor) throw new HttpError(403, 'Undo actor mismatch');
  if (object?.type === 'Follow') {
    if (idOf(object.object) !== buildActorUrl((await localActor(recipientId)).preferred_username)) return;
    check(await db.from('actor_followers').delete().eq('local_actor_id', recipientId).eq('follower_actor_url', activity.actor));
    return;
  }
  const id = idOf(object);
  if (!id) throw new HttpError(400, 'Undo activity has no identifier');
  check(await db.rpc('undo_remote_interaction', { p_activity_id: id, p_actor_id: await remoteActorId(db, activity.actor) }));
};

const create: Handler = async (activity, recipientId) => {
  const { object } = activity;
  if (!object) throw new HttpError(400, 'Create activity missing object');
  await audit(activity, recipientId, { object_type: object.type });
  if (!OBJECT_TYPES.includes(object.type)) return;
  const authorId = await remoteActorId(db, activity.actor);
  const { data: created } = check(await db.from('ap_objects').upsert({
    remote_object_id: object.id, type: object.type, content: object, attributed_to: authorId,
    published_at: object.published || activity.published || new Date().toISOString(), content_warning: object.summary || null,
  }, { onConflict: 'remote_object_id', ignoreDuplicates: true }).select('id,attributed_to,content').maybeSingle());
  if (object.inReplyTo) {
    const saved = created || await resolveKnownObject(db, object.id);
    if (saved) {
      if (saved.attributed_to !== authorId) throw new HttpError(403, 'Object ownership mismatch');
      await linkRemoteReply(db, saved.id, saved.content?.inReplyTo);
    }
  }
  const { data: cached } = check(await db.from('remote_actors_cache').select('id').eq('actor_url', activity.actor).maybeSingle());
  if (!cached) {
    // The post is already stored; a missing display name is no reason to have it redelivered.
    try { await cacheRemoteActor(db, activity.actor, await fetchActorAs(recipientId, activity.actor)); }
    catch { console.warn('Could not cache the remote author'); }
  }
};

/** Stored under the id that the sender chose, so it must be the sender's own. */
const like: Handler = async (activity, recipientId) => {
  const objectUrl = idOf(activity.object);
  if (!objectUrl) throw new HttpError(400, 'Like activity missing object reference');
  requireSameOrigin(activity.id, activity);
  await audit(activity, recipientId, { object_type: 'Note' });
  const target = await resolveKnownObject(db, objectUrl);
  if (!target || target.deleted_at || target.moderation_status !== 'published') return;
  check(await db.rpc('record_remote_like', { p_activity_id: activity.id, p_actor_id: await remoteActorId(db, activity.actor), p_target_id: target.id }));
};

const announce: Handler = async (activity, recipientId) => {
  const objectUrl = idOf(activity.object);
  if (!objectUrl) throw new HttpError(400, 'Announce activity missing object reference');
  requireSameOrigin(activity.id, activity);
  await audit(activity, recipientId, { object_type: 'Note' });
  // Boost counts read object.id as a local row id, so a remote address must stay a plain string.
  check(await db.from('ap_objects').upsert({ remote_object_id: activity.id, type: 'Announce',
    attributed_to: await remoteActorId(db, activity.actor), content: { ...activity, object: objectUrl } },
  { onConflict: 'remote_object_id', ignoreDuplicates: true }));
};

const remove: Handler = async (activity, recipientId) => {
  const objectUrl = idOf(activity.object);
  if (!objectUrl) throw new HttpError(400, 'Delete activity missing object reference');
  const now = new Date().toISOString();
  check(await db.from('ap_objects').update({ type: 'Tombstone', content: { id: objectUrl, type: 'Tombstone', deleted: now } })
    .eq('remote_object_id', objectUrl).eq('attributed_to', await remoteActorId(db, activity.actor)));
  check(await db.from('inbox_items').update({ processed_at: now }).eq('sender', activity.actor).contains('content', { object: { id: objectUrl } }));
  await audit(activity, recipientId, { object_type: activity.object?.type || 'Unknown', processed_at: now });
};

const update: Handler = async (activity, recipientId) => {
  const { object } = activity;
  if (!object) throw new HttpError(400, 'Update activity missing object');
  await audit(activity, recipientId, { object_type: object.type ?? null });
  if (ACTOR_TYPES.includes(object.type)) {
    if (object.id !== activity.actor) throw new HttpError(403, 'Actor update ownership mismatch');
    await cacheRemoteActor(db, activity.actor, object);
  } else if (typeof object === 'object' && object.id) {
    check(await db.from('ap_objects').update({ content: object })
      .eq('remote_object_id', object.id).eq('attributed_to', await remoteActorId(db, activity.actor)));
  }
};

/** Account migration: everyone here who follows the old account follows the new one instead. */
const move: Handler = async (activity, recipientId) => {
  const oldUrl = activity.actor, newUrl = idOf(activity.target);
  if (idOf(activity.object) !== oldUrl || !newUrl) throw new HttpError(400, 'Move must name the sender and a new account');
  await audit(activity, recipientId, { object_type: 'Person' });
  const newAccount = await fetchActorAs(recipientId, newUrl);
  if (![newAccount.alsoKnownAs].flat().includes(oldUrl)) return;
  await cacheRemoteActor(db, newUrl, newAccount);

  const { data: follows } = check(await db.from('outgoing_follows').select('local_actor_id,actors!inner(user_id,preferred_username)')
    .eq('remote_actor_url', oldUrl).eq('status', 'accepted'));
  // deno-lint-ignore no-explicit-any
  for (const { local_actor_id, actors: follower } of (follows || []) as any[]) {
    const id = buildActivityId();
    // Persist the Follow ID before a fast remote Accept can arrive. A retried Move leaves existing follows alone.
    const { data: added } = check(await db.from('outgoing_follows').upsert(
      { local_actor_id, remote_actor_url: newUrl, follow_activity_id: id, status: 'pending' },
      { onConflict: 'local_actor_id,remote_actor_url', ignoreDuplicates: true }).select('id'));
    if (!added?.length) continue;
    await enqueue(local_actor_id, { '@context': CONTEXT, type: 'Follow', id, actor: buildActorUrl(follower.preferred_username), object: newUrl, to: [newUrl] });
    if (follower.user_id) check(await db.from('notifications').insert({
      type: 'account_moved', recipient_id: follower.user_id, object_id: oldUrl, object_type: 'actor',
      content: `${oldUrl} has moved to ${newUrl} — we re-followed automatically`, read: false,
    }));
  }
  const { data: old } = check(await db.from('remote_actors_cache').select('actor_data').eq('actor_url', oldUrl).maybeSingle());
  await cacheRemoteActor(db, oldUrl, { ...old?.actor_data, movedTo: newUrl });
};

/** A report from another server goes to staff only: the reported member must see neither it nor its sender. */
const flag: Handler = async activity => {
  const objects = strings([activity.object].flat().map(idOf)).slice(0, 20);
  if (!objects.length) throw new HttpError(400, 'Flag activity missing object');
  const reason = typeof activity.content === 'string' ? activity.content.slice(0, 2000) : '';
  check(await db.from('federation_alerts').insert({
    alert_type: 'federated_report', severity: 'warning',
    message: `${new URL(activity.actor).hostname}: ${reason || 'no reason given'} — ${objects.map(url => localObjectId(url) || url.slice(0, 500)).join(', ')}`,
    metadata: { sender: activity.actor, objects: objects.map(url => url.slice(0, 2000)), reason },
  }));
};

/** The sender blocked one local account: end both follow relationships with that account. */
const block: Handler = async (activity, recipientId) => {
  await audit(activity, recipientId, { object_type: 'Actor' });
  if (idOf(activity.object) !== buildActorUrl((await localActor(recipientId)).preferred_username)) return;
  check(await db.from('actor_followers').delete().eq('local_actor_id', recipientId).eq('follower_actor_url', activity.actor));
  check(await db.from('outgoing_follows').delete().eq('local_actor_id', recipientId).eq('remote_actor_url', activity.actor));
};

const HANDLERS: Record<string, Handler> = {
  Follow: follow, Accept: settleFollow('accepted'), Reject: settleFollow('rejected'), Undo: undo, Create: create,
  Like: like, Announce: announce, Delete: remove, Update: update, Move: move, Flag: flag, Block: block,
};

async function readActivity(req: Request): Promise<{ activity: Activity; body: string }> {
  if (Number(req.headers.get('content-length')) > MAX_BYTES) throw new HttpError(413, 'Activity too large');
  let body: string, activity: Activity;
  try { body = await readBody(req, MAX_BYTES); activity = JSON.parse(body); }
  catch { throw new HttpError(400, 'Invalid body'); }
  if (![activity?.id, activity?.actor, activity?.type].every(value => typeof value === 'string')) {
    throw new HttpError(400, 'Activity id, type and actor are required');
  }
  if (isLocalUrl(activity.actor)) throw new HttpError(403, 'Local actors do not deliver here');
  return { activity, body };
}

/** Posts must be public and belong to the actor that signed the delivery. */
function requirePublicOwnedObject(activity: Activity) {
  const { object } = activity;
  if (!['Create', 'Update'].includes(activity.type) || !OBJECT_TYPES.includes(object?.type)) return;
  if (!strings(activity.to, activity.cc, object.to, object.cc).includes(PUBLIC)) {
    throw new HttpError(422, 'Private and followers-only federation posts are not supported');
  }
  if (typeof object.id !== 'string' || object.attributedTo !== activity.actor) throw new HttpError(403, 'Object ownership does not match the sender');
  requireSameOrigin(object.id, activity);
}

Deno.serve(postHandler(async req => {
  const url = new URL(req.url);
  const path = functionPath(url, 'inbox');
  if (!path || path.length > 1) throw new HttpError(404, 'Not found');
  const remoteHost = requestAddress(req);
  await outboundBudget(db, 'inbox', remoteHost, 100, 10000);
  logRequest(remoteHost, url.pathname);

  const named = path.length ? await namedRecipient(path[0]) : null;
  const { activity, body } = await readActivity(req);
  // The concerned local actor also signs the key lookup, for servers that answer only signed requests.
  const localRecipient = named ?? await sharedRecipient(activity);
  // Ownership is exact, not merely a matching hostname (two users share one host).
  if (!await verifySignature(req, body, keyId => fetchPublicKey(keyId, activity.actor, localRecipient))) throw new HttpError(401, 'Invalid signature or actor ownership');

  // From here the sender is verified: an unsigned request cannot frame another server.
  const senderHost = new URL(activity.actor).hostname.toLowerCase();
  const { data: autoBlocked } = await db.rpc('instance_auto_blocked', { p_host: senderHost });
  if (autoBlocked === true) throw new HttpError(403, 'Server temporarily blocked');
  await instanceOffense(senderHost, 'volume', 600);
  if (await isBlocked('blocked_domains', 'host', senderHost)) throw new HttpError(403, 'Domain blocked');
  if (await isBlocked('blocked_actors', 'actor_url', activity.actor)) {
    await instanceOffense(senderHost, 'blocked actor deliveries', 30);
    throw new HttpError(403, 'Actor blocked');
  }

  // Receipts count per sender, so no server can use up another server's activity id.
  const { data: received } = check(await db.from('federation_receipts').select('activity_id')
    .eq('activity_id', activity.id).eq('actor_url', activity.actor).maybeSingle());
  if (received) return jsonResponse({ success: true }, 202);

  const recipientId = activity.type === 'Flag' ? named : localRecipient;
  if (!recipientId && activity.type !== 'Flag') return jsonResponse({ success: true, note: 'no local recipient' }, 202);
  requirePublicOwnedObject(activity);

  // Members can read activities stored under their own actor, so a report is stored without one.
  check(await db.from('activities').insert({ actor_id: activity.type === 'Flag' ? null : recipientId, type: activity.type, payload: activity }));
  // Unsupported activities are kept for future reference.
  await (HANDLERS[activity.type] ?? audit)(activity, recipientId ?? '');
  check(await db.from('federation_receipts').upsert({ activity_id: activity.id, actor_url: activity.actor }));
  return jsonResponse({ success: true }, 202);
}));
