import { adminHandler, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

/** Removes expired operational rows. Published content stays until its author deletes it. */
Deno.serve(adminHandler(async req => {
  const { dryRun = false } = req.body ? await requestBody(req, 1024) : {};
  const db = serviceClient();
  const expired = (table: string) => dryRun
    ? db.from(table).select("id", { count: "exact", head: true })
    : db.from(table).delete({ count: "exact" });
  const jobs = {
    federationLogs: expired("federation_request_logs").lt("timestamp", daysAgo(30)),
    processedQueue: expired("federation_queue_partitioned").eq("status", "processed").lt("processed_at", daysAgo(7)),
    expiredCache: expired("remote_actors_cache").lt("expires_at", daysAgo(0)),
    // A null acknowledged_at never compares as older, so unread alerts stay.
    oldAlerts: expired("federation_alerts").lt("acknowledged_at", daysAgo(30)),
    ...(dryRun ? {} : { instanceHealthReset: db.from("remote_instances")
      .update({ request_count_24h: 0, error_count_24h: 0 }, { count: "exact" }).gt("request_count_24h", 0) }),
  };
  const results: Record<string, number> = {};
  for (const [name, job] of Object.entries(jobs)) {
    const { count, error } = await job;
    if (error) throw error;
    results[name] = count || 0;
  }
  return jsonResponse({ success: true, dryRun, results, totalCleaned: Object.values(results).reduce((a, b) => a + b, 0) });
}));
