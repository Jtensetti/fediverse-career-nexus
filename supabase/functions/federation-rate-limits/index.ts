import { adminHandler, HttpError, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

const PAGE = 1000, MAX_PAGES = 20;

/** Verified deliveries received from, and accepted by, each server in the last 24 hours. */
async function busiestServers(db: ReturnType<typeof serviceClient>) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), counts = new Map<string, number>();
  for (const [table, address, time] of [["federation_receipts", "actor_url", "received_at"], ["federation_deliveries", "inbox", "delivered_at"]]) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await db.from(table).select(address).gte(time, since).order(time).order(address).range(page * PAGE, (page + 1) * PAGE - 1);
      if (error) throw error;
      for (const row of (data || []) as unknown as Record<string, string>[]) {
        if (!URL.canParse(row[address])) continue;
        const { host } = new URL(row[address]);
        counts.set(host, (counts.get(host) || 0) + 1);
      }
      if ((data?.length || 0) < PAGE) break;
    }
  }
  return [...counts].map(([host, requests]) => ({ host, requests })).sort((a, b) => b.requests - a.requests).slice(0, 20);
}

Deno.serve(adminHandler(async req => {
  const { action, host, windowMinutes = 10, requestThreshold } = await requestBody(req, 4096);
  const db = serviceClient();
  if (action === "getServers") return jsonResponse({ servers: await busiestServers(db) });
  if (action !== "getLimitedHosts" && (typeof host !== "string" || !host)) throw new HttpError(400, "Invalid host");
  if (!Number.isFinite(windowMinutes) || Number(windowMinutes) <= 0) throw new HttpError(400, "Invalid window");
  const since = new Date(Date.now() - Number(windowMinutes) * 60 * 1000).toISOString();

  if (action === "getStatus") {
    const { data, count, error } = await db.from("federation_request_logs").select("*", { count: "exact" })
      .eq("remote_host", host).gte("timestamp", since).order("timestamp", { ascending: false }).limit(50);
    if (error) throw error;
    return jsonResponse({ count: count || 0, requests: data });
  }
  if (action === "clearLogs") {
    const { error } = await db.from("federation_request_logs").delete().eq("remote_host", host);
    if (error) throw error;
    return jsonResponse({ success: true });
  }
  if (action === "getLimitedHosts") {
    const { data, error } = await db.rpc("get_rate_limited_hosts", { window_start: since, request_threshold: requestThreshold });
    if (error) throw error;
    return jsonResponse({ hosts: data || [] });
  }
  throw new HttpError(400, "Invalid action");
}));
