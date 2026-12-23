// Caller: src/components/auth/MFARecoveryDialog.tsx
// Stores an MFA recovery request and tells the administrators by email.
import { sendEmail } from "../_shared/email.ts";
import { escapeHtml } from "../_shared/actor-document.ts";
import { HttpError, postHandler, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { outboundBudget, requestAddress } from "../_shared/outbound-budget.ts";

const isEmail = (value: string) => value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

Deno.serve(postHandler(async req => {
  const body = await requestBody(req, 16384);
  const email = text(body.email).toLowerCase();
  if (!isEmail(email)) throw new HttpError(400, "Invalid email address");
  const username = text(body.username).slice(0, 120) || null, message = text(body.message).slice(0, 2000) || null;
  // Legacy client context only: this field is not proof of a login or password.
  const loginEmail = text(body.attempted_login_email).toLowerCase();
  const attemptedLoginEmail = isEmail(loginEmail) ? loginEmail : null;

  const admin = serviceClient();
  // Every request emails all administrators, so new addresses must not be a way around the per-email limit.
  await outboundBudget(admin, "request-mfa-recovery", requestAddress(req), 5, 30);
  const { count, error: countError } = await admin.from("mfa_recovery_requests").select("id", { count: "exact", head: true })
    .eq("email", email).gte("created_at", new Date(Date.now() - 60 * 60 * 1000).toISOString());
  if (countError) throw countError;
  if ((count ?? 0) >= 3) throw new HttpError(429, "Too many requests. Please wait before trying again.");

  // The caller is often locked out, so a valid session is used when present but never required.
  const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  const userId = token ? (await admin.auth.getUser(token)).data.user?.id ?? null : null;
  const { data: inserted, error: insertError } = await admin.from("mfa_recovery_requests")
    .insert({ user_id: userId, email, username, message, attempted_login_email: attemptedLoginEmail })
    .select("id, created_at").single();
  if (insertError) throw insertError;

  try {
    const { data: roles } = await admin.from("user_roles").select("user_id").eq("role", "admin");
    const users = await Promise.all((roles ?? []).map(role => admin.auth.admin.getUserById(role.user_id)));
    const to = users.flatMap(({ data }) => data.user?.email ?? []);
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (to.length && resendKey) {
      const html = `
        <h2>New MFA recovery request</h2>
        <p><strong>Form email:</strong> ${escapeHtml(email)}</p>
        ${attemptedLoginEmail ? `<p><strong>User-supplied email context (unverified):</strong> ${escapeHtml(attemptedLoginEmail)}</p>` : ""}
        <p>Form details are unverified and do not prove a successful login or ownership of an account.</p>
        ${username ? `<p><strong>Username:</strong> ${escapeHtml(username)}</p>` : ""}
        ${message ? `<p><strong>Message:</strong></p><blockquote>${escapeHtml(message).replace(/\n/g, "<br>")}</blockquote>` : ""}
        <p><strong>Submitted:</strong> ${inserted.created_at}</p>
        <p><strong>Request ID:</strong> ${inserted.id}</p>
        <hr>
        <p>Review and respond in the moderation dashboard.</p>
      `;
      await sendEmail(resendKey, {
        from: "Nolto Support <noreply@nolto.social>", to, reply_to: email,
        subject: `[Nolto] MFA recovery request from ${email}`, html,
      });
    }
  } catch (error) {
    // The request is saved and visible in the moderation dashboard.
    console.error("Admin notification failed", error);
  }
  return jsonResponse({ success: true, id: inserted.id });
}));
