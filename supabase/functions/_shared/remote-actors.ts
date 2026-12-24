import { serviceClient } from './local-actor.ts';
import { readJson, remoteFetch, remoteUrl } from './remote-fetch.ts';

type Backend = ReturnType<typeof serviceClient>;
const DAY = 24 * 60 * 60 * 1000;

/** Store a verified actor document, replacing the row for the same address. */
export async function cacheRemoteActor(db: Backend, actorUrl: string, document: unknown) {
  const { error } = await db.from('remote_actors_cache').upsert({
    actor_url: actorUrl, actor_data: document,
    last_accessed_at: new Date().toISOString(), expires_at: new Date(Date.now() + 7 * DAY).toISOString(),
  }, { onConflict: 'actor_url' });
  if (error) throw error;
}

/** The database stamps last_accessed_at on every write, never on a read. */
export const isFreshActor = (row?: { last_accessed_at: string | null }) =>
  Date.parse(row?.last_accessed_at ?? '') > Date.now() - DAY;

/** The local row that owns a remote account's content; created the first time it is needed. */
export async function remoteActorId(db: Backend, actorUrl: string): Promise<string> {
  const find = async () => {
    const { data, error } = await db.from('actors').select('id').eq('remote_actor_url', actorUrl).eq('is_remote', true).maybeSingle();
    if (error) throw error;
    return data?.id as string | undefined;
  };
  const known = await find();
  if (known) return known;
  // The database keeps the name in step with the account's stored profile.
  const { data: cached, error: cacheError } = await db.from('remote_actors_cache').select('actor_data').eq('actor_url', actorUrl).maybeSingle();
  if (cacheError) throw cacheError;
  const { data: created, error } = await db.from('actors').insert({
    remote_actor_url: actorUrl, type: 'Person', is_remote: true, status: 'active',
    preferred_username: String(cached?.actor_data?.preferredUsername || new URL(actorUrl).pathname.split('/').filter(Boolean).pop() || 'unknown').slice(0, 100),
  }).select('id').single();
  if (!error) return created.id;
  // Another delivery created it in the meantime.
  const other = error.code === '23505' ? await find() : undefined;
  if (!other) throw error;
  return other;
}

/** The account that an address like user@server belongs to, asked of that server. */
export async function resolveAccount(acct: string): Promise<string> {
  const match = /^(?:acct:|@)?([^@\s/:?#]+)@([^@\s/:?#]+)$/.exec(acct.trim());
  if (!match) throw new Error('Use username@server for an account address');
  const domain = remoteUrl(`https://${match[2].toLowerCase()}`).hostname;
  const url = `https://${domain}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${match[1]}@${domain}`)}`;
  const document = await readJson(await remoteFetch(url, { headers: { Accept: 'application/jrd+json' } }), 64 * 1024);
  const link = document.links?.find((link: { rel?: string; type?: string }) =>
    link.rel === 'self' && (link.type === 'application/activity+json' || link.type?.startsWith('application/ld+json')));
  if (typeof link?.href !== 'string') throw new Error('No ActivityPub actor found');
  // The answer may name the account differently (letter case, another domain). What Nolto shows is
  // taken from the account itself, so nothing in this answer can lend it somebody else's name.
  return remoteUrl(link.href).href;
}

export async function isBlockedByNolto(db: Backend, actorUrl: string): Promise<boolean> {
  const [domain, actor] = await Promise.all([
    db.from('blocked_domains').select('status').eq('host', new URL(actorUrl).hostname.toLowerCase()).maybeSingle(),
    db.from('blocked_actors').select('status').eq('actor_url', actorUrl).maybeSingle(),
  ]);
  if (domain.error || actor.error) throw domain.error || actor.error;
  return domain.data?.status === 'blocked' || actor.data?.status === 'blocked';
}

/** Hand an activity to the delivery worker, which retries until the other server answers. */
export async function enqueue(db: Backend, actorId: string, activity: Record<string, unknown>) {
  const { data: partition, error } = await db.rpc('actor_id_to_partition_key', { actor_uuid: actorId });
  if (error) throw error;
  const { error: insertError } = await db.from('federation_queue_partitioned').insert({ actor_id: actorId, activity, status: 'pending', partition_key: partition });
  if (insertError) throw insertError;
}
