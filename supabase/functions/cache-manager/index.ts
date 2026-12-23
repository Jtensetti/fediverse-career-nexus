import { adminHandler, HttpError, requestBody } from "../_shared/user-auth.ts";
import { fetchActorDocument } from "../_shared/remote-fetch.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { cacheRemoteActor } from "../_shared/remote-actors.ts";

Deno.serve(adminHandler(async req => {
  const { action } = await requestBody(req, 4096);
  const db = serviceClient(), table = "remote_actors_cache", now = new Date().toISOString();

  if (action === "cleanup") {
    const { count, error } = await db.from(table).delete({ count: "exact" }).lt("expires_at", now);
    if (error) throw error;
    return jsonResponse({ success: true, cleaned: count || 0 });
  }
  if (action === "prewarm") {
    const { data: popular, error } = await db.from(table).select("actor_url").order("hit_count", { ascending: false }).limit(50);
    if (error) throw error;
    let refreshed = 0;
    for (const { actor_url } of popular || []) {
      try {
        // A previously valid peer can change its DNS, redirects or identity.
        await cacheRemoteActor(db, actor_url, await fetchActorDocument(actor_url));
        refreshed++;
      } catch { console.warn("Could not refresh a cached account"); }
    }
    return jsonResponse({ success: true, refreshed, total: popular?.length || 0 });
  }
  if (action === "stats") {
    const { data, error } = await db.from(table).select("hit_count, expires_at");
    if (error) throw error;
    const totalEntries = data.length, expiredEntries = data.filter(row => Date.parse(row.expires_at) < Date.now()).length;
    const totalHits = data.reduce((sum, row) => sum + (row.hit_count || 0), 0);
    return jsonResponse({ success: true, stats: { totalEntries, expiredEntries, activeEntries: totalEntries - expiredEntries,
      totalHits, averageHitsPerEntry: (totalEntries ? totalHits / totalEntries : 0).toFixed(2) } });
  }
  if (action === "invalidate") {
    const actorUrl = new URL(req.url).searchParams.get("actor_url");
    if (!actorUrl) throw new HttpError(400, "actor_url parameter required");
    const { error } = await db.from(table).delete().eq("actor_url", actorUrl);
    if (error) throw error;
    return jsonResponse({ success: true, invalidated: actorUrl });
  }
  throw new HttpError(400, "Unknown action. Use: cleanup, prewarm, stats, invalidate");
}));
