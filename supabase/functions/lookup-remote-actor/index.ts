import { outboundBudget } from "../_shared/outbound-budget.ts";
import { serviceClient, jsonResponse } from "../_shared/local-actor.ts";
import { postHandler, requestBody, requireUser, HttpError } from "../_shared/user-auth.ts";
import { fetchActorAs } from "../_shared/http-signature.ts";
import { cacheRemoteActor } from "../_shared/remote-actors.ts";
import { remoteUrl, remoteFetch, readJson, fetchActorDocument } from "../_shared/remote-fetch.ts";

Deno.serve(postHandler(async req => {
  const { user } = await requireUser(req);
  const db = serviceClient();
  await outboundBudget(db, "lookup-remote-actor", user.id, 30);
  const { resource } = await requestBody(req, 2048);
  if (typeof resource !== "string" || resource.length > 320) throw new HttpError(400, "Invalid account address");
  const match = resource.replace(/^acct:/, "").replace(/^@/, "").match(/^([^@\s/:?#]+)@([^@\s/:?#]+)$/);
  if (!match) throw new HttpError(400, "Use username@server");
  const [, username, host] = match;
  const domain = remoteUrl(`https://${host.toLowerCase()}`).hostname;
  const acct = `${username}@${domain}`;
  const webfinger = await readJson(await remoteFetch(`https://${domain}/.well-known/webfinger?resource=${encodeURIComponent(`acct:${acct}`)}`, {
    headers: { Accept: "application/jrd+json" },
  }), 64 * 1024);
  if (webfinger.subject !== `acct:${acct}`) throw new HttpError(422, "WebFinger identity mismatch");
  const actorUrl = webfinger.links?.find((link: { rel?: string; type?: string; href?: string }) =>
    link.rel === "self" && ["application/activity+json", 'application/ld+json; profile="https://www.w3.org/ns/activitystreams"'].includes(link.type || ""))?.href;
  if (typeof actorUrl !== "string") throw new HttpError(404, "No ActivityPub account found");
  const { data: own } = await db.from("actors").select("id").eq("user_id", user.id).eq("is_remote", false).eq("status", "active").maybeSingle();
  const actor = await (own ? fetchActorAs(own.id, actorUrl) : fetchActorDocument(actorUrl));
  await cacheRemoteActor(db, actorUrl, actor);
  return jsonResponse({ success: true, actorUrl, inbox: actor.inbox, cached: false });
}));
