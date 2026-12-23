import { federationHeaders, jsonResponse } from "../_shared/local-actor.ts";
// Retired: nothing called it and it read a view and columns the database does not have.
Deno.serve(req => req.method === "OPTIONS" ? new Response(null, { headers: federationHeaders }) :
  jsonResponse({ error: "This statistics endpoint is no longer available." }, 410));
