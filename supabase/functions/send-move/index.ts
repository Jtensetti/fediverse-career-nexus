import { outboundBudget } from "../_shared/outbound-budget.ts";
import { userHandler, requestBody } from "../_shared/user-auth.ts";
import { serviceClient, jsonResponse } from "../_shared/local-actor.ts";
import { buildActorUrl, buildActivityId } from "../_shared/federation-urls.ts";
import { fetchActorAs } from "../_shared/http-signature.ts";
Deno.serve(userHandler(async (req, { user }) => {
  const db = serviceClient();
  await outboundBudget(db, "send-move", user.id, 5);
  const body = await requestBody(req, 4096);
  try {
    const { new_account_url } = body;
    if (typeof new_account_url !== "string" || new_account_url.length > 2048) return jsonResponse({ error: "Invalid destination URL" }, 400);
    const { data: actor, error } = await db.from("actors").select("id, preferred_username, moved_to")
      .eq("user_id", user.id).eq("is_remote", false).eq("status", "active").single();
    if (error) throw error;
    const actorUrl = buildActorUrl(actor.preferred_username);
    if (new_account_url === actorUrl) return jsonResponse({ error: "Choose a different account" }, 400);
    const target = await fetchActorAs(actor.id, new_account_url);
    if (!Array.isArray(target.alsoKnownAs) || !target.alsoKnownAs.includes(actorUrl)) return jsonResponse({ error: "Add your Nolto actor URL as an alias on the destination account first." }, 409);
    const activity = { "@context": "https://www.w3.org/ns/activitystreams", id: buildActivityId(), type: "Move", actor: actorUrl,
      object: actorUrl, target: target.id, to: ["https://www.w3.org/ns/activitystreams#Public"] };
    const { error: moveError } = await db.rpc("begin_actor_move", { actor_uuid: actor.id, target_url: target.id, move_activity: activity });
    if (moveError) throw moveError;
    return jsonResponse({ success: true, queued: true, movedTo: target.id }, 202);
  } catch (error) { console.error("Account move failed", error); return jsonResponse({ error: "Could not start the move. Check the destination and alias." }, 409); }
}));
