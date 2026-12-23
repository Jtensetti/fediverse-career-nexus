import { adminHandler, HttpError, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

Deno.serve(adminHandler(async req => {
  const { action, host, windowMinutes = 10, requestThreshold } = await requestBody(req, 4096);
  const db = serviceClient();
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
