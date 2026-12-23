import { functionPath, getFederationBaseUrl } from "../_shared/federation-urls.ts";
import { federationHeaders, jsonResponse, serviceClient } from "../_shared/local-actor.ts";

const SCHEMA = "http://nodeinfo.diaspora.software/ns/schema/2.0";
const CACHE_TTL = 60 * 60 * 1000;
let cached: { usage: unknown; expiresAt: number } | undefined;

async function usage() {
  if (cached && cached.expiresAt > Date.now()) return cached.usage;
  const db = serviceClient();
  const since = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const members = () => db.from("profiles").select("id", { count: "exact", head: true }).is("deleted_at", null);
  // Copies of other servers' posts have a remote_object_id and are not this server's to report.
  const notes = () => db.from("ap_objects").select("id", { count: "exact", head: true })
    .eq("type", "Note").is("remote_object_id", null).is("deleted_at", null).eq("moderation_status", "published");
  const counts = await Promise.all([members(), members().gte("updated_at", since(30)), members().gte("updated_at", since(180)),
    notes().is("content->>inReplyTo", null), notes().not("content->>inReplyTo", "is", null)]);
  const failed = counts.find(result => result.error);
  if (failed) throw failed.error;
  const [total, activeMonth, activeHalfyear, localPosts, localComments] = counts.map(result => result.count || 0);
  cached = { usage: { users: { total, activeMonth, activeHalfyear }, localPosts, localComments }, expiresAt: Date.now() + CACHE_TTL };
  return cached.usage;
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: federationHeaders });
  const path = (functionPath(new URL(req.url), "nodeinfo") || []).join("/");
  if (["", "nodeinfo", ".well-known/nodeinfo"].includes(path)) {
    return jsonResponse({ links: [{ rel: SCHEMA, href: `${getFederationBaseUrl()}/functions/v1/nodeinfo/2.0` }] });
  }
  if (path !== "2.0" && path !== "nodeinfo/2.0") return jsonResponse({ error: "Not found" }, 404);
  try {
    return jsonResponse({
      version: "2.0",
      // The 2.0 schema allows only name and version here; the repository link belongs in metadata.
      software: { name: "nolto", version: "1.0.0" },
      protocols: ["activitypub"],
      services: { inbound: [], outbound: [] },
      usage: await usage(),
      openRegistrations: true,
      metadata: {
        nodeName: "Nolto",
        nodeDescription: "Ett öppet nätverk för arbetslivet i fediversum",
        repository: "https://github.com/Jtensetti/fediverse-career-nexus",
        maintainer: { name: "Nolto", email: "kontakt@nolto.social" },
        langs: ["sv", "en"],
      },
    }, 200, `application/json; profile="${SCHEMA}#"`);
  } catch (error) {
    console.error("NodeInfo lookup failed", error);
    return jsonResponse({ error: "Statistics are temporarily unavailable" }, 503);
  }
});
