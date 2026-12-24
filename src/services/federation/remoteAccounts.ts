import { supabase } from "@/lib/supabase";
import { getProxiedMediaUrl } from "@/lib/mediaProxy";

/** An account on another server. Nolto stores only what that server publishes. */
export interface RemoteAccount {
  url: string;
  /** user@server: also the address of the account's page here, /profile/user@server. */
  handle: string;
  host: string;
  name: string;
  summary: string;
  avatar: string | null;
  header: string | null;
  profileUrl: string;
}

/** Bridgy Fed, the independent bridge between ActivityPub and Bluesky. */
export const BLUESKY_BRIDGE_HOST = "bsky.brid.gy";
export const BLUESKY_BRIDGE_ACTOR = `https://${BLUESKY_BRIDGE_HOST}/${BLUESKY_BRIDGE_HOST}`;

type Row = { actor_url: string; username: string; host: string; name: string; avatar_url: string | null;
  summary?: string | null; header_url?: string | null; profile_url?: string };
const proxied = (url: string | null | undefined) => url ? getProxiedMediaUrl(url) : null;

export const toRemoteAccount = (row: Row): RemoteAccount => ({
  url: row.actor_url, handle: `${row.username}@${row.host}`, host: row.host, name: row.name, summary: row.summary ?? "",
  avatar: proxied(row.avatar_url), header: proxied(row.header_url), profileUrl: row.profile_url ?? row.actor_url,
});

export async function getRemoteAccounts(urls: (string | null | undefined)[]): Promise<Map<string, RemoteAccount>> {
  const wanted = [...new Set(urls.filter((url): url is string => !!url))];
  if (!wanted.length) return new Map();
  const { data, error } = await supabase.rpc("remote_accounts", { p_urls: wanted });
  if (error) throw error;
  return new Map(data.map(row => [row.actor_url, toRemoteAccount(row)]));
}

/** An account Nolto already knows. Works without signing in and asks no other server. */
export async function findRemoteAccount(handle: string): Promise<RemoteAccount | null> {
  const [username, host] = handle.split("@");
  const { data: url, error } = await supabase.rpc("find_remote_account", { p_username: username, p_host: host });
  if (error) throw error;
  return url ? (await getRemoteAccounts([url])).get(url) ?? null : null;
}

export type FederationProblem = "not_found" | "bluesky_not_bridged" | "blocked" | "no_actor" | "too_many" | "unavailable";
export class FederationError extends Error {
  readonly problem: FederationProblem;
  constructor(problem: FederationProblem) { super(problem); this.problem = problem; }
}
async function call<T>(name: string, body: Record<string, unknown>, forbidden: FederationProblem): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  const response = (error as { context?: unknown }).context;
  if (!(response instanceof Response)) throw new FederationError("unavailable");
  const { error: message } = await response.json().catch(() => ({})) as { error?: unknown };
  throw new FederationError(response.status === 404 ? (message === "bluesky_not_bridged" ? message : "not_found")
    : response.status === 403 ? (String(message).includes("blocked") ? "blocked" : forbidden)
    : response.status === 429 ? "too_many" : "unavailable");
}

/** Asks the other server about an address: an account, a Bluesky handle or a link to a profile or post. */
export async function lookupAddress(resource: string): Promise<{ path: string; account?: RemoteAccount }> {
  const { path, account } = await call<{ path: string; account?: Row }>("lookup-remote-actor", { resource }, "blocked");
  return { path, account: account && toRemoteAccount(account) };
}

export type RemoteAction = "follow" | "unfollow" | "block" | "unblock";
export const sendRemoteAction = (url: string, action: RemoteAction) =>
  call<{ status?: string }>("send-follow", { remoteActorUrl: url, action }, "no_actor");

export interface RemoteRelation { follow: "none" | "pending" | "accepted"; followsYou: boolean; blocked: boolean }
export async function getRemoteRelation(url: string, userId: string): Promise<RemoteRelation> {
  const { data: actor, error: actorError } = await supabase.from("public_actors").select("id").eq("user_id", userId).eq("is_remote", false).maybeSingle();
  if (actorError) throw actorError;
  const block = supabase.from("remote_blocks").select("id").eq("user_id", userId).eq("actor_url", url).maybeSingle();
  const [blocked, following, follower] = await Promise.all([block, ...(actor?.id ? [
    supabase.from("outgoing_follows").select("status").eq("local_actor_id", actor.id).eq("remote_actor_url", url).maybeSingle(),
    supabase.from("actor_followers").select("status").eq("local_actor_id", actor.id).eq("follower_actor_url", url).maybeSingle(),
  ] as const : [])]);
  for (const result of [blocked, following, follower]) if (result?.error) throw result.error;
  const status = following?.data?.status;
  return { follow: status === "accepted" || status === "pending" ? status : "none",
    followsYou: follower?.data?.status === "accepted", blocked: !!blocked.data };
}

export interface RemoteConnections { accounts: RemoteAccount[]; total: number }
export async function getRemoteConnections(userId: string, followers: boolean, limit = 200): Promise<RemoteConnections> {
  const { data, error } = await supabase.rpc("remote_connections", { p_user_id: userId, p_followers: followers }).limit(limit);
  if (error) throw error;
  return { accounts: data.map(toRemoteAccount), total: Number(data[0]?.total ?? 0) };
}
