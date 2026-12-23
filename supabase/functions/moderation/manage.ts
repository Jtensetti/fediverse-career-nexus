import { HttpError, requestBody, requireAdmin } from "../_shared/user-auth.ts";
import { federationHeaders, jsonResponse, serviceClient } from "../_shared/local-actor.ts";

const headers = { ...federationHeaders, "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS" };

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers });
  try {
    await requireAdmin(req);
    const params = new URL(req.url).searchParams, type = params.get("type");
    if (!type) throw new HttpError(400, "type required");
    const [table, column] = type === "domain" ? ["blocked_domains", "host"] : ["blocked_actors", "actor_url"];
    const list = serviceClient().from(table);
    if (req.method === "GET") {
      const { data, error } = await list.select("*");
      if (error) throw error;
      return jsonResponse(data);
    }
    if (req.method === "POST") {
      const body = await requestBody(req, 8192);
      if (typeof body[column] !== "string" || !body[column]) throw new HttpError(400, `${column} required`);
      const { error } = await list.upsert({ [column]: body[column], reason: body.reason }, { onConflict: column });
      if (error) throw error;
      return jsonResponse({ success: true });
    }
    if (req.method === "DELETE") {
      const target = params.get("target");
      if (!target) throw new HttpError(400, "target required");
      const { error } = await list.delete().eq(column, target);
      if (error) throw error;
      return jsonResponse({ success: true });
    }
    throw new HttpError(405, "Method not allowed");
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse({ error: error.message }, error.status);
    console.error("Block list request failed", error);
    return jsonResponse({ error: "The request could not be completed" }, 500);
  }
});
