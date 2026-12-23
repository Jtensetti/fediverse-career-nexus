// Public, no sign-in: receives a notice of suspected illegal content and opens a private case.
// Off until DSA_INTAKE_ENABLED is "on"; the page then offers the email route instead.
import { postHandler, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { requestAddress } from "../_shared/outbound-budget.ts";
import { rateKey } from "../_shared/dsa.ts";
import { validateNotice } from "./handler.ts";

Deno.serve(postHandler(async (req) => {
  if (Deno.env.get("DSA_INTAKE_ENABLED") !== "on") return jsonResponse({ error: "intake_unavailable" }, 503);
  const result = validateNotice(await requestBody(req, 16384));
  if (!result.ok) return jsonResponse({ error: "invalid", fields: result.fields }, 400);
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const rate = [
    { key: await rateKey(secret, "ip", requestAddress(req)), limit: 5 },
    { key: "all", limit: 150 },
    ...(result.notice.email ? [{ key: await rateKey(secret, "mail", result.notice.email), limit: 5 }] : []),
  ];
  const { data, error } = await serviceClient(10000).rpc("dsa_submit_notice", { p: result.notice, p_rate: rate });
  if (error || !data) { console.error("[dsa-notice] store failed", error?.code ?? "unknown"); return jsonResponse({ error: "unavailable" }, 503); }
  const stored = data as { ref?: string; receipt_email?: boolean; error?: string };
  if (stored.error === "rate_limited") return jsonResponse({ error: "rate_limited" }, 429);
  return jsonResponse({ ref: stored.ref, receipt_email: stored.receipt_email === true });
}));
