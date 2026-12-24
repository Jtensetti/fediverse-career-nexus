import { serviceClient } from './local-actor.ts';
import { buildActorUrl, getFederationBaseUrl, isLocalDomain } from './federation-urls.ts';
import { CONTEXT, MENTION, plainText, unwrap, type MentionTag } from './local-content.ts';
import { remoteUrl } from './remote-fetch.ts';

type Backend = ReturnType<typeof serviceClient>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function localObjectId(url: string): string | null {
  try {
    const parsed = new URL(url);
    const prefix = '/functions/v1/objects/';
    const id = parsed.pathname.slice(prefix.length);
    return parsed.origin === getFederationBaseUrl() && parsed.pathname.startsWith(prefix) &&
      !parsed.username && !parsed.password && !parsed.search && !parsed.hash && UUID.test(id) ? id : null;
  } catch { return null; }
}

export function objectAddress(row: { id: string; remote_object_id?: string | null }) {
  return row.remote_object_id ? remoteUrl(row.remote_object_id).href : `${getFederationBaseUrl()}/functions/v1/objects/${row.id}`;
}

type FindAccount = (username: string, host: string) => Promise<string | null>;
export const knownAccount = (db: Backend): FindAccount => async (username, host) => {
  const { data, error } = await db.rpc('find_remote_account', { p_username: username, p_host: host });
  if (error) throw error;
  return data;
};

/** Everyone the text names as @user or @user@server, and exists. */
async function mentionTags(db: Backend, text: string, find: FindAccount): Promise<MentionTag[]> {
  const names = [...new Map([...text.replace(/<[^>]*>/g, ' ').matchAll(MENTION)].map(match => [match[0].toLowerCase(), match])).values()].slice(0, 20);
  const isLocal = (host?: string) => !host || isLocalDomain(host);
  const localNames = names.filter(([, , host]) => isLocal(host)).map(([, username]) => username.toLowerCase());
  const { data, error } = localNames.length ? await db.from('actors').select('preferred_username').in('preferred_username', localNames)
    .eq('is_remote', false).eq('status', 'active') : { data: [], error: null };
  if (error) throw error;
  const members = new Set((data || []).map((row: { preferred_username: string }) => row.preferred_username));
  const tags = await Promise.all(names.map(async ([name, username, host]): Promise<MentionTag | null> => {
    const member = username.toLowerCase();
    const href = !isLocal(host) ? await find(username, host) : members.has(member) ? buildActorUrl(member) : null;
    return href ? { type: 'Mention', href, name } : null;
  }));
  return tags.filter(tag => tag !== null);
}

/** Other servers read a poll again to see how it stands. */
async function countVotes(db: Backend, pollId: string, key: string, options: any[]) {
  const { data, error } = await db.rpc('get_poll_results', { poll_uuid: pollId });
  if (error) throw error;
  const counts = new Map((data || []).map((row: any) => [row.option_index, Number(row.vote_count)]));
  return { votersCount: Number(data?.[0]?.voters_count ?? 0),
    [key]: options.map((option, index) => ({ type: 'Note', name: option?.name, replies: { type: 'Collection', totalItems: counts.get(index) ?? 0 } })) };
}

/** A vote is a private note to the poll's author that says nothing but the name of the option. */
export function voteActivity(actorUsername: string, vote: { vote_id: string; poll: string; author: string; option: string }) {
  const actor = buildActorUrl(actorUsername), id = `${actor}#votes/${vote.vote_id}`, to = [remoteUrl(vote.author).href];
  return { '@context': CONTEXT, type: 'Create', id: `${id}/activity`, actor, to, cc: [],
    object: { id, type: 'Note', name: vote.option, attributedTo: actor, inReplyTo: remoteUrl(vote.poll).href, to, cc: [] } };
}

/** The local poll that a received note votes in, or null for an ordinary note. */
export const votedPoll = (note: any): string | null =>
  note?.type === 'Note' && typeof note.name === 'string' && !note.content && typeof note.inReplyTo === 'string' ? localObjectId(note.inReplyTo) : null;

/**
 * Replaces Nolto's own references in a stored post with addresses that other servers understand: the post it
 * answers or repeats, and everyone it names. The same transformation is used for delivery and for reading.
 */
export async function resolveAddresses(db: Backend, row: any, find: FindAccount = knownAccount(db)) {
  const body = unwrap(row.content);
  if (!body) return row;
  const updated = { ...body, tag: [
    ...[body.tag ?? []].flat().filter((tag: any) => tag?.type !== 'Mention'), ...await mentionTags(db, plainText(row.content), find)] };
  const options = ['oneOf', 'anyOf'].find(key => Array.isArray(body[key]));
  if (options) Object.assign(updated, await countVotes(db, row.id, options, body[options]));
  const target = row.type === 'Announce' ? body.object?.id : body.inReplyTo;
  if (typeof target === 'string' && UUID.test(target)) {
    const { data: parent, error } = await db.from('ap_objects').select('id,remote_object_id,attributed_to').eq('id', target).maybeSingle();
    if (error) throw error;
    // A deleted parent keeps its canonical local tombstone address.
    updated[row.type === 'Announce' ? 'object' : 'inReplyTo'] = objectAddress(parent || { id: target });
    if (parent?.attributed_to) {
      const { data: actor, error } = await db.from('actors').select('is_remote,remote_actor_url,preferred_username').eq('id', parent.attributed_to).single();
      if (error) throw error;
      const href = actor.is_remote ? remoteUrl(actor.remote_actor_url).href : buildActorUrl(actor.preferred_username);
      // Being named in the tags is what makes other servers tell the author about the answer.
      if (!updated.tag.some((tag: any) => tag?.href === href)) updated.tag.push({ type: 'Mention', href, name: `@${actor.preferred_username}@${new URL(href).hostname}` });
    }
  }
  return { ...row, content: row.content?.type === 'Create' ? { ...row.content, object: updated } : updated };
}

export function reactionActivity(actorUsername: string, snapshot: {
  reaction_id: string; target_id: string; remote_object_id?: string | null;
  target_remote: boolean; target_actor_url?: string | null; target_username: string;
}, undo = false) {
  const actor = buildActorUrl(actorUsername);
  const recipient = snapshot.target_remote ? remoteUrl(snapshot.target_actor_url || '').href : buildActorUrl(snapshot.target_username);
  const like = { '@context': CONTEXT, type: 'Like', id: `${actor}#like-${snapshot.reaction_id}`, actor,
    object: objectAddress({ id: snapshot.target_id, remote_object_id: snapshot.remote_object_id }), to: [recipient], cc: [] };
  return undo ? { '@context': CONTEXT, type: 'Undo', id: `${actor}#undo-like-${snapshot.reaction_id}`, actor, object: like, to: [recipient], cc: [] } : like;
}

export async function resolveKnownObject(db: Backend, address: string) {
  const id = localObjectId(address);
  const query = db.from('ap_objects').select('id,content,attributed_to,moderation_status,deleted_at');
  const { data, error } = await (id ? query.eq('id', id) : query.eq('remote_object_id', remoteUrl(address).href)).maybeSingle();
  if (error) throw error;
  return data;
}

export async function linkRemoteReply(db: Backend, replyId: string, address: unknown) {
  if (typeof address !== 'string') return;
  const parent = await resolveKnownObject(db, address);
  if (!parent || parent.deleted_at || parent.moderation_status !== 'published') return;
  const { data: link, error } = await db.from('federation_reply_links').select('root_id').eq('reply_id', parent.id).maybeSingle();
  if (error) throw error;
  const root = unwrap(parent.content)?.rootPost;
  const rootId = link?.root_id || (typeof root === 'string' && UUID.test(root) ? root : parent.id);
  const { error: saved } = await db.from('federation_reply_links').upsert({ reply_id: replyId, parent_id: parent.id, root_id: rootId }, { onConflict: 'reply_id', ignoreDuplicates: true });
  if (saved) throw saved;
}
