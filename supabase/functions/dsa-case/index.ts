// Public, no sign-in: opens one side of one case from the personal link in a DSA email and
// accepts a request for review. The link token arrives in the request body, never in a URL.
import { postHandler, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { sha256Hex, TOKEN_PATTERN } from "../_shared/dsa.ts";

Deno.serve(postHandler(async (req) => {
  const body = await requestBody(req, 16384);
  if (typeof body.token !== "string" || !TOKEN_PATTERN.test(body.token)) return jsonResponse({ error: "not_found" }, 404);
  const hash = await sha256Hex(body.token);
  const db = serviceClient(10000);
  if (body.action === "review") {
    const statement = typeof body.statement === "string" ? body.statement.trim() : "";
    if (statement.length < 10 || statement.length > 5000) return jsonResponse({ error: "invalid", fields: { statement: "between_10_and_5000_characters" } }, 400);
    const { data, error } = await db.rpc("dsa_token_appeal", { p_hash: hash, p_statement: statement });
    if (error) {
      if (error.code === "42501") return jsonResponse({ error: "not_found" }, 404);
      if (error.code === "23505") return jsonResponse({ error: "already_requested" }, 409);
      if (error.code === "22023") return jsonResponse({ error: "not_possible" }, 409);
      console.error("[dsa-case] review failed", error.code ?? "unknown");
      return jsonResponse({ error: "unavailable" }, 503);
    }
    return jsonResponse(data);
  }
  const { data, error } = await db.rpc("dsa_token_case", { p_hash: hash });
  if (error) { console.error("[dsa-case] view failed", error.code ?? "unknown"); return jsonResponse({ error: "unavailable" }, 503); }
  if (!data) return jsonResponse({ error: "not_found" }, 404);
  return jsonResponse(data);
}));
