// Caller: src/components/moderation/MfaRecoveryQueue.tsx (admin only)
// Rejects a request, or stores the hash of a single-use token and emails the link to the user's
// REGISTERED address, never to the address in the form.
import { HttpError, postHandler, requestBody, requireAdmin, uuid } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { escapeHtml } from "../_shared/actor-document.ts";
import { randomToken, tokenHash } from "../_shared/oauth.ts";
import { sendEmail } from "../_shared/email.ts";
import { getSiteUrl } from "../_shared/federation-urls.ts";

const TOKEN_TTL_MINUTES = 30;
type RecoveryRequest = { user_id: string | null; username: string | null; email: string | null };

/**
 * Form details can identify a candidate, never prove ownership. The legacy
 * attempted_login_email claim is ignored, including on existing requests.
 */
async function findAccount(admin: ReturnType<typeof serviceClient>, request: RecoveryRequest) {
  if (request.user_id) return { userId: request.user_id, source: "user_id" };
  if (request.username) {
    const { data, error } = await admin.from("profiles").select("id").eq("username", request.username).maybeSingle();
    if (error) throw error;
    if (data) return { userId: data.id as string, source: "username" };
  }
  if (request.email) {
    const { data, error } = await admin.rpc("get_user_id_by_email", { _email: request.email.toLowerCase() });
    if (error) throw error;
    if (data) return { userId: data as string, source: "form_email" };
  }
  throw new HttpError(404, "no_user_match");
}

Deno.serve(postHandler(async req => {
  const caller = await requireAdmin(req);
  const body = await requestBody(req, 1024);
  const requestId = uuid(body.request_id, "request_id");
  if (body.action === "reject") {
    const admin = serviceClient();
    // A link that was already sent must stop working too.
    const { error: linkError } = await admin.from("mfa_recovery_tokens").delete().eq("request_id", requestId).is("used_at", null);
    if (linkError) throw linkError;
    const { data, error } = await admin.from("mfa_recovery_requests")
      .update({ status: "rejected", handled_by: caller.id, handled_at: new Date().toISOString() })
      .eq("id", requestId).in("status", ["pending", "in_progress"]).select("id").maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, "Request not found");
    const { error: auditError } = await admin.from("moderation_actions").insert({
      type: "mfa_recovery_rejected", moderator_id: caller.id, reason: `MFA recovery request ${requestId} rejected`,
    });
    if (auditError) console.error("Recovery audit entry failed", auditError.code);
    return jsonResponse({ success: true });
  }
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) throw new HttpError(503, "email_unavailable");
  const admin = serviceClient();
  const { data: request, error: requestError } = await admin.from("mfa_recovery_requests")
    .select("id, user_id, email, username").eq("id", requestId).maybeSingle();
  if (requestError) throw requestError;
  if (!request) throw new HttpError(404, "Request not found");

  const { userId, source } = await findAccount(admin, request);
  const { data: account, error: accountError } = await admin.auth.admin.getUserById(userId);
  if (accountError) throw accountError;
  if (!account.user?.email) throw new HttpError(400, "User has no email on file");

  const token = randomToken();
  const { error: tokenError } = await admin.from("mfa_recovery_tokens").insert({
    user_id: userId, token_hash: await tokenHash(token), created_by_admin_id: caller.id, request_id: request.id,
    expires_at: new Date(Date.now() + TOKEN_TTL_MINUTES * 60 * 1000).toISOString(),
  });
  if (tokenError) throw tokenError;
  const { error: statusError } = await admin.from("mfa_recovery_requests")
    .update({ status: "in_progress", handled_by: caller.id, handled_at: new Date().toISOString() }).eq("id", request.id);
  if (statusError) throw statusError;

  const link = `${getSiteUrl()}/aterstall-mfa?token=${token}`;
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#1a1a1a">
      <h2 style="color:#1a1a1a">Återställ tvåfaktorsautentisering</h2>
      <p>Hej,</p>
      <p>En administratör har initierat en återställning av tvåfaktorsautentisering för ditt Nolto-konto.</p>
      <p>Klicka på knappen nedan inom <strong>30 minuter</strong>. Du kommer behöva logga in med ditt lösenord för att slutföra återställningen.</p>
      <p style="margin:24px 0">
        <a href="${escapeHtml(link)}"
           style="background:#1a1a1a;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;display:inline-block">
          Återställ 2FA
        </a>
      </p>
      <p style="color:#666;font-size:13px">Eller kopiera länken: <br>${escapeHtml(link)}</p>
      <hr style="border:none;border-top:1px solid #e5e5e5;margin:24px 0">
      <p style="color:#666;font-size:13px">
        <strong>Var detta inte du?</strong> Ignorera detta mail och kontakta support omedelbart på
        <a href="mailto:jtensetti@protonmail.com">jtensetti@protonmail.com</a>. Din MFA förblir aktiv tills länken används.
      </p>
    </div>
  `;
  try {
    await sendEmail(resendKey, {
      from: "Nolto Support <noreply@nolto.social>", to: account.user.email,
      subject: "Återställ tvåfaktorsautentisering på Nolto", html,
    });
  } catch (error) {
    console.error("Recovery email failed", error);
    throw new HttpError(502, "email_failed");
  }

  const { error: auditError } = await admin.from("moderation_actions").insert({
    type: "mfa_recovery_link_issued", target_user_id: userId, moderator_id: caller.id,
    reason: `MFA recovery link issued for request ${request.id} (matched via: ${source})`,
  });
  if (auditError) console.error("Recovery audit entry failed", auditError.code);
  return jsonResponse({ success: true });
}));
