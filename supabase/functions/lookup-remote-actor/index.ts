import { outboundBudget } from "../_shared/outbound-budget.ts";
import { parseLocalResource } from "../_shared/actor-document.ts";
import { localObjectId } from "../_shared/federated-interactions.ts";
import { isLocalUrl } from "../_shared/federation-urls.ts";
import { signedGet } from "../_shared/http-signature.ts";
import { serviceClient, jsonResponse } from "../_shared/local-actor.ts";
import { postHandler, requestBody, requireUser, HttpError } from "../_shared/user-auth.ts";
import { cacheRemoteActor, isBlockedByNolto, resolveAccount } from "../_shared/remote-actors.ts";
import { importRemotePost, OBJECT_TYPES } from "../_shared/remote-content.ts";
import { fetchActivityJson, fetchActorDocument, remoteUrl } from "../_shared/remote-fetch.ts";
import { blueskyResource } from "./bluesky.ts";

/**
 * Finds what a pasted address stands for, and answers where to see it in Nolto: an account (user@server,
 * a Bluesky handle or a profile address) or a public post on another server.
 */
Deno.serve(postHandler(async req => {
  const { user } = await requireUser(req);
  const db = serviceClient();
  await outboundBudget(db, "lookup-remote-actor", user.id, 30);
  const { resource: requested } = await requestBody(req, 4096);
  if (typeof requested !== "string" || !requested.trim() || requested.length > 2048) throw new HttpError(400, "Invalid address");
  const text = requested.trim().replace(/^(?:acct:|@)/, "");
  const local = parseLocalResource(/^[^@/\s]+@[^@/\s]+$/.test(text) ? `acct:${text}` : text);
  if (local) return jsonResponse({ success: true, path: `/profile/${local}` });
  const postId = localObjectId(text) ?? (isLocalUrl(text) ? new URL(text).pathname.match(/^\/post\/([0-9a-f-]{36})$/)?.[1] : null);
  if (postId) return jsonResponse({ success: true, path: `/post/${postId}` });

  const { data: own } = await db.from("actors").select("id").eq("user_id", user.id).eq("is_remote", false).eq("status", "active").maybeSingle();
  const signed = own ? signedGet(own.id) : undefined;
  const bluesky = blueskyResource(text), resource = bluesky ?? text;
  try {
    let actorUrl: string;
    if (/^https:\/\//i.test(resource)) {
      const document = await fetchActivityJson(remoteUrl(resource).href, signed);
      if (OBJECT_TYPES.includes(document?.type)) {
        const post = await importRemotePost(db, resource, own?.id);
        if (!post || post.deleted_at || post.moderation_status !== "published") throw new HttpError(404, "The post is not available");
        return jsonResponse({ success: true, path: `/post/${post.id}` });
      }
      if (typeof document?.id !== "string") throw new Error("Neither an account nor a post");
      actorUrl = remoteUrl(document.id).href;
    } else actorUrl = await resolveAccount(resource);
    if (await isBlockedByNolto(db, actorUrl)) throw new HttpError(403, "This account is blocked by the instance");
    await cacheRemoteActor(db, actorUrl, await fetchActorDocument(actorUrl, signed));
    const { data, error } = await db.rpc("remote_accounts", { p_urls: [actorUrl] });
    if (error) throw error;
    const [account] = data;
    return jsonResponse({ success: true, path: `/profile/${account.username}@${account.host}`, account });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    console.warn("Address lookup failed");
    throw new HttpError(404, bluesky ? "bluesky_not_bridged" : "not_found");
  }
}));
