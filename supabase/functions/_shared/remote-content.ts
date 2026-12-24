import { knownAccount, linkRemoteReply, resolveKnownObject } from './federated-interactions.ts';
import { signedGet } from './http-signature.ts';
import { serviceClient } from './local-actor.ts';
import { PUBLIC } from './local-content.ts';
import { cacheRemoteActor, isBlockedByNolto, isFreshActor, remoteActorId, resolveAccount } from './remote-actors.ts';
import { fetchActivityJson, fetchActorDocument, remoteUrl } from './remote-fetch.ts';

type Backend = ReturnType<typeof serviceClient>;
export const OBJECT_TYPES = ['Note', 'Article', 'Question'];

/** Makes sure that the account's name and picture are known. */
export async function rememberActor(db: Backend, actorUrl: string, signerId?: string | null) {
  const { data, error } = await db.from('remote_actors_cache').select('last_accessed_at').eq('actor_url', actorUrl).maybeSingle();
  if (error) throw error;
  if (!isFreshActor(data ?? undefined)) await cacheRemoteActor(db, actorUrl, await fetchActorDocument(actorUrl, signerId ? signedGet(signerId) : undefined));
}

/** A post from any other server, read from the server it belongs to and never from whoever pointed at it. */
export async function importRemotePost(db: Backend, address: string, signerId?: string | null) {
  const known = await resolveKnownObject(db, address);
  if (known) return known;
  const signed = signerId ? signedGet(signerId) : undefined;
  let url = remoteUrl(address).href, object = await fetchActivityJson(url, signed);
  if (typeof object?.id === 'string' && new URL(object.id).origin !== new URL(url).origin) {
    url = remoteUrl(object.id).href;
    object = await fetchActivityJson(url, signed);
  }
  if (!OBJECT_TYPES.includes(object?.type)) throw new Error('Not a post');
  const origin = new URL(url).origin, { id, attributedTo } = object;
  if (typeof id !== 'string' || typeof attributedTo !== 'string' || new URL(id).origin !== origin || new URL(attributedTo).origin !== origin) {
    throw new Error('The post does not belong to the server it was read from');
  }
  if (![object.to, object.cc].flat().includes(PUBLIC)) throw new Error('The post is not public');
  if (await isBlockedByNolto(db, attributedTo)) throw new Error('The author is blocked');
  await rememberActor(db, attributedTo, signerId);
  const { error } = await db.from('ap_objects').upsert({
    remote_object_id: id, type: object.type, content: object, attributed_to: await remoteActorId(db, attributedTo),
    published_at: publishedAt(object.published), content_warning: object.summary || null,
  }, { onConflict: 'remote_object_id', ignoreDuplicates: true });
  if (error) throw error;
  const saved = await resolveKnownObject(db, id);
  if (saved && object.inReplyTo) await linkRemoteReply(db, saved.id, object.inReplyTo);
  return saved;
}

/** Another server's clock: never in the future, so that nothing can be pinned to the top of the feed. */
export function publishedAt(value: unknown): string {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return new Date(Math.min(Number.isNaN(time) ? Date.now() : time, Date.now())).toISOString();
}

/** For delivery: accounts that Nolto has not met yet are looked up on their own server. */
export const findAccount = (db: Backend, signerId: string) => async (username: string, host: string) => {
  const known = await knownAccount(db)(username, host);
  if (known) return known;
  try {
    const actorUrl = await resolveAccount(`${username}@${host}`);
    if (await isBlockedByNolto(db, actorUrl)) return null;
    await rememberActor(db, actorUrl, signerId);
    return actorUrl;
  } catch { return null; }
};
