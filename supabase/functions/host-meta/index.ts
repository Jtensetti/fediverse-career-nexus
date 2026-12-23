import { getFederationBaseUrl } from "../_shared/federation-urls.ts";
import { federationHeaders, jsonResponse } from "../_shared/local-actor.ts";

Deno.serve(req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: federationHeaders });
  const path = new URL(req.url).pathname;
  if (!/\/host-meta(?:\.json)?$/.test(path)) return jsonResponse({ error: "Not Found" }, 404);
  const template = `${getFederationBaseUrl()}/.well-known/webfinger?resource={uri}`;
  const json = path.endsWith(".json") || req.headers.get("accept")?.includes("application/json");
  return new Response(json ? JSON.stringify({ links: [{ rel: "lrdd", type: "application/jrd+json", template }] }) :
    `<?xml version="1.0" encoding="UTF-8"?>
<XRD xmlns="http://docs.oasis-open.org/ns/xri/xrd-1.0">
  <Link rel="lrdd" type="application/jrd+json" template="${template}"/>
</XRD>`, { headers: { ...federationHeaders, "Cache-Control": "public, max-age=86400",
    "Content-Type": json ? "application/json" : "application/xrd+xml; charset=utf-8" } });
});
