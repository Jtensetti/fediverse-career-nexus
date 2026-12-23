import { federationHeaders, jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { logMetrics } from "../_shared/logger.ts";

const QUEUE_WARNING = 500, QUEUE_LIMIT = 1000;

/** Public status for the health page: totals only, never error details. */
Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: federationHeaders });
  const traceId = crypto.randomUUID(), started = performance.now();
  const { data, error } = await serviceClient(5000).from("federation_queue_stats").select("pending_count");
  const latency = Math.round(performance.now() - started);
  const pending = (data || []).reduce((total, row) => total + (row.pending_count || 0), 0);
  const database = error ? "fail" : latency < 500 ? "pass" : "warn";
  const queue = error || pending > QUEUE_LIMIT ? "fail" : pending > QUEUE_WARNING ? "warn" : "pass";
  const healthy = database !== "fail" && queue !== "fail";
  if (!healthy) console.error("[healthz] Unhealthy", traceId, logMetrics({ durationMs: latency, queueSize: pending }));
  const response = jsonResponse({
    status: !healthy ? "unhealthy" : queue === "warn" ? "degraded" : "healthy",
    timestamp: new Date().toISOString(), traceId,
    checks: {
      database: { status: database, latency_ms: latency,
        message: { fail: "Database check failed", warn: "Database response time slow", pass: "Database responding normally" }[database] },
      queue: { status: queue, pending_count: pending, max_allowed: QUEUE_LIMIT,
        message: error ? "Queue check failed" : queue === "pass" ? "Queue depth normal" : `Queue depth high: ${pending} pending items` },
    },
  }, healthy ? 200 : 503);
  response.headers.set("X-Trace-ID", traceId);
  return response;
});
