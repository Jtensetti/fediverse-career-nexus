// One-time terms notice. Reachable only with the backend's own worker credentials; a dry run
// by default. Sending also needs the confirmation phrase and the TERMS_NOTICE_SEND switch.
import { workerHandler } from "../_shared/user-auth.ts";
import { jsonResponse } from "../_shared/local-actor.ts";
import { createClient } from "npm:@supabase/supabase-js@2.117.2";
import { sendTextEmail } from "../_shared/email.ts";
import { CONTACT, runTermsNotice, SUBJECT, TERMS_VERSION, termsNoticeOptions, termsNoticeText, type AudienceRow } from "./handler.ts";

const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false, autoRefreshToken: false },
});
const must = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw new Error("Database request failed"); return data; };

Deno.serve(workerHandler(async (req) => {
  const options = termsNoticeOptions(await req.text());
  if (!options) return jsonResponse({ error: "Body must be empty, {\"dryRun\": true} or a confirmed send for this version" }, 400);
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!options.dryRun) {
    if (Deno.env.get("TERMS_NOTICE_SEND") !== TERMS_VERSION) return jsonResponse({ error: "Sending is switched off" }, 409);
    if (!apiKey) return jsonResponse({ error: "Email delivery is not configured" }, 503);
  }
  const text = termsNoticeText();
  const result = await runTermsNotice({
    audience: async () => (must(await supabase.rpc("terms_notice_audience")) ?? []) as AudienceRow[],
    recorded: async () => must(await supabase.from("terms_notice_deliveries").select("user_id, email_hash, state, attempts").eq("version", TERMS_VERSION)) ?? [],
    hash: async email => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${TERMS_VERSION}\n${email}`));
      return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
    },
    claim: async (userId, emailHash) => must(await supabase.rpc("claim_terms_notice", { _version: TERMS_VERSION, _user_id: userId, _email_hash: emailHash })) === true,
    finish: async (userId, sent) => {
      must(await supabase.from("terms_notice_deliveries")
        .update(sent ? { state: "sent", sent_at: new Date().toISOString() } : { state: "failed" })
        .eq("version", TERMS_VERSION).eq("user_id", userId).eq("state", "claimed"));
    },
    send: (to, idempotencyKey) => sendTextEmail(apiKey!, { from: "Nolto <noreply@nolto.social>", to: [to], reply_to: CONTACT, subject: SUBJECT, text }, { idempotencyKey }),
    pause: () => new Promise(resolve => setTimeout(resolve, 600)),
    log: message => console.error(`[send-terms-notice] ${message}`),
  }, options);
  return jsonResponse(result);
}));
