import { serviceClient } from './local-actor.ts';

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
  const { data, error } = await db.from('actors').select('id').eq('remote_actor_url', actorUrl).order('created_at').limit(1).maybeSingle();
  if (error) throw error;
  if (data) return data.id;
  const { data: created, error: createError } = await db.from('actors').insert({
    remote_actor_url: actorUrl, preferred_username: actorUrl.split('/').filter(Boolean).pop() || 'unknown',
    type: 'Person', is_remote: true, status: 'active',
  }).select('id').single();
  if (createError) throw createError;
  return created.id;
}
