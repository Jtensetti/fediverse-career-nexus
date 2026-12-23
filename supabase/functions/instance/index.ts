import { federationHeaders, jsonResponse } from "../_shared/local-actor.ts";
// Retired: the gateway serves /api/v1/instance and /api/v2/instance from mastodon-api.
Deno.serve(req => req.method === "OPTIONS" ? new Response(null, { headers: federationHeaders }) :
  jsonResponse({ error: "Use /api/v2/instance." }, 410));
