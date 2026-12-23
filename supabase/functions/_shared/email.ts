/** Resend's HTTPS API, without a second SDK/runtime dependency. */
type Message = { from: string; to: string | string[]; subject: string; text?: string; html?: string; reply_to?: string };
/** Text-only delivery: no HTML part, so the provider has nothing to add a tracking image or rewritten link to. */
export const sendTextEmail = (apiKey: string, message: Omit<Message, "html"> & { text: string }, options: { idempotencyKey?: string } = {}) => post(apiKey, message, options);
export const sendEmail = (apiKey: string, message: Message & { html: string }, options: { idempotencyKey?: string } = {}) => post(apiKey, message, options);
async function post(apiKey: string, message: Message, options: { idempotencyKey?: string }) {
  const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers,
    body: JSON.stringify(message), signal: AbortSignal.timeout(10000), redirect: "error",
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
}
