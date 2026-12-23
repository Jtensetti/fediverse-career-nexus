import { federationHeaders, jsonResponse } from "../_shared/local-actor.ts";
// Retired: the scheduled `federation` worker visits every partition itself, and this job is disabled.
Deno.serve(req => req.method === "OPTIONS" ? new Response(null, { headers: federationHeaders }) :
  jsonResponse({ error: "Delivery is handled by the scheduled worker." }, 410));
