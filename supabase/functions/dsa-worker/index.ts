// DSA mail outbox worker. Reachable only with the backend's own worker credentials.
// Sends nothing unless DSA_MAIL_ENABLED is "on"; otherwise it only reports the queue.
import { workerHandler } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { getSiteUrl } from "../_shared/federation-urls.ts";
import { sendTextEmail } from "../_shared/email.ts";
import { DSA_CONTACT, linkToken, sha256Hex } from "../_shared/dsa.ts";
import { runDsaWorker, type OutboxRow } from "./handler.ts";

const must = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw new Error("Database request failed"); return data; };

Deno.serve(workerHandler(async (req) => {
  let dryRun = false;
  const raw = (await req.text()).trim();
  if (raw && raw !== "{}") {
    try { const body = JSON.parse(raw); if (Object.keys(body).some(key => key !== "dryRun") || typeof body.dryRun !== "boolean") throw new Error("body"); dryRun = body.dryRun; }
    catch { return jsonResponse({ error: "Body must be empty or {\"dryRun\": true}" }, 400); }
  }
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const enabled = Deno.env.get("DSA_MAIL_ENABLED") === "on" && !!apiKey;
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = serviceClient(20000);
  return jsonResponse(await runDsaWorker({
    enabled, site: getSiteUrl(), contact: DSA_CONTACT,
    pending: async () => (must(await db.rpc("dsa_outbox_pending")) ?? {}) as Record<string, number>,
    claim: async limit => (must(await db.rpc("dsa_claim_outbox", { p_limit: limit })) ?? []) as unknown as OutboxRow[],
    finish: async (id, state, error) => { must(await db.rpc("dsa_finish_outbox", { p_id: id, p_state: state, p_error: error ?? null })); },
    token: id => linkToken(secret, id),
    hash: sha256Hex,
    issueToken: async (id, hash) => { must(await db.rpc("dsa_issue_token", { p_outbox: id, p_hash: hash })); },
    send: (to, subject, text, idempotencyKey) => sendTextEmail(apiKey!, { from: "Nolto <noreply@nolto.social>", to: [to], reply_to: DSA_CONTACT, subject, text }, { idempotencyKey }),
    retention: async () => (must(await db.rpc("dsa_retention")) ?? 0) as number,
    pause: () => new Promise(resolve => setTimeout(resolve, 600)),
    log: message => console.error(`[dsa-worker] ${message}`),
  }, { dryRun }));
}));
