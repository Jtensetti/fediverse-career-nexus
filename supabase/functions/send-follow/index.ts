import { outboundBudget } from "../_shared/outbound-budget.ts";
import { HttpError, userHandler, requestBody } from "../_shared/user-auth.ts";
import { serviceClient, jsonResponse } from "../_shared/local-actor.ts";
import { buildActorUrl, buildActivityId } from "../_shared/federation-urls.ts";
import { remoteUrl } from "../_shared/remote-fetch.ts";
import { cacheRemoteActor, enqueue, isBlockedByNolto, resolveAccount } from "../_shared/remote-actors.ts";
import { fetchActorAs, signedFetch } from "../_shared/http-signature.ts";
import { CONTEXT } from "../_shared/local-content.ts";

type Db = ReturnType<typeof serviceClient>;
type Relation = { db: Db; actorId: string; userId: string; actorUrl: string; target: string };
const must = <T extends { error: unknown }>(result: T): T => { if (result.error) throw result.error; return result; };

const activity = ({ actorUrl, target }: Relation, type: string, id: string, object: unknown = target) =>
  ({ "@context": CONTEXT, id, type, actor: actorUrl, object, to: [target] });
/** Embeds the original, without its own context and audience. */
const undo = (relation: Relation, type: string, id: string) =>
  enqueue(relation.db, relation.actorId, activity(relation, "Undo", buildActivityId(), { id, type, actor: relation.actorUrl, object: relation.target }));
const followRow = async ({ db, actorId, target }: Relation) => must(await db.from("outgoing_follows")
  .select("id, status, follow_activity_id").eq("local_actor_id", actorId).eq("remote_actor_url", target).maybeSingle()).data;

async function unblock(relation: Relation) {
  const { db, userId, target } = relation;
  const { data: removed } = must(await db.from("remote_blocks").delete().eq("user_id", userId).eq("actor_url", target).select("activity_id").maybeSingle());
  if (removed) await undo(relation, "Block", removed.activity_id);
}

/** Leaving never depends on the other server answering: the worker delivers the message and retries. */
async function unfollow(relation: Relation) {
  const existing = await followRow(relation);
  if (!existing) return;
  must(await relation.db.from("outgoing_follows").delete().eq("id", existing.id));
  await undo(relation, "Follow", existing.follow_activity_id || buildActivityId());
}

async function block(relation: Relation) {
  const { db, actorId, userId, target } = relation, id = buildActivityId();
  const { data: added } = must(await db.from("remote_blocks").upsert({ user_id: userId, actor_url: target, activity_id: id },
    { onConflict: "user_id,actor_url", ignoreDuplicates: true }).select("id"));
  must(await db.from("actor_followers").delete().eq("local_actor_id", actorId).eq("follower_actor_url", target));
  must(await db.from("outgoing_follows").delete().eq("local_actor_id", actorId).eq("remote_actor_url", target));
  if (added?.length) await enqueue(db, actorId, activity(relation, "Block", id));
}

async function follow(relation: Relation) {
  const { db, actorId, target } = relation;
  if (await isBlockedByNolto(db, target)) throw new HttpError(403, "This account is blocked by the instance");
  const remote = await fetchActorAs(actorId, target);
  await cacheRemoteActor(db, target, remote);
  await unblock(relation);
  const existing = await followRow(relation);
  if (existing?.status === "accepted") return "accepted";
  const id = existing?.follow_activity_id || buildActivityId();
  // Save before delivering: Mastodon may send Accept before the POST returns.
  must(await db.from("outgoing_follows").upsert({ local_actor_id: actorId, remote_actor_url: target,
    follow_activity_id: id, status: "pending", updated_at: new Date().toISOString() }, { onConflict: "local_actor_id,remote_actor_url" }));
  const response = await signedFetch(remote.inbox, { method: "POST", body: JSON.stringify(activity(relation, "Follow", id)) }, actorId);
  await response.body?.cancel();
  if (!response.ok) throw new Error(`The remote server answered ${response.status}`);
  return (await followRow(relation))?.status ?? "pending";
}

const ACTIONS: Record<string, (relation: Relation) => Promise<string | void>> = { follow, unfollow, block, unblock };

Deno.serve(userHandler(async (req, { user }) => {
  const db = serviceClient();
  await outboundBudget(db, "send-follow", user.id, 30);
  const { localActorId, remoteActorUrl, acct, action = "follow" } = await requestBody(req, 4096);
  if (typeof action !== "string" || !Object.hasOwn(ACTIONS, action)) throw new HttpError(400, "Invalid action");
  let query = db.from("actors").select("id, preferred_username, moved_to").eq("user_id", user.id).eq("is_remote", false).eq("status", "active");
  if (localActorId !== undefined) query = query.eq("id", localActorId);
  const { data: actor } = must(await query.maybeSingle());
  if (!actor || actor.moved_to) throw new HttpError(403, "You do not own an active local actor");
  try {
    if (typeof remoteActorUrl !== "string" && typeof acct !== "string") throw new HttpError(400, "An account address or actor URL is required");
    const target = remoteUrl(typeof remoteActorUrl === "string" ? remoteActorUrl : await resolveAccount(acct as string)).href;
    const actorUrl = buildActorUrl(actor.preferred_username);
    if (target === actorUrl) throw new HttpError(400, "You cannot follow yourself");
    if (target.length > 2048) throw new HttpError(400, "The address is too long");
    const status = await ACTIONS[action]({ db, actorId: actor.id, userId: user.id, actorUrl, target });
    return jsonResponse({ success: true, action, ...(status ? { status } : {}) }, 202);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.error("Follow request failed", error);
    throw new HttpError(502, "Could not send the request. Check the account address and retry.");
  }
}));
