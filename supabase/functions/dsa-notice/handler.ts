/**
 * Validation for a notice of suspected illegal content (DSA Article 16). No side effects at
 * import. Nothing is fetched from the reported address and no files are accepted.
 */
export const CATEGORIES = ["illegal_speech", "threats", "privacy", "intellectual_property", "fraud", "child_safety", "terrorism", "other"] as const;
export interface Notice {
  url: string; explanation: string; category: string; country: string; name: string; email: string;
  identity_withheld: boolean; good_faith: true; language: "sv" | "en";
}
type Result = { ok: true; notice: Notice } | { ok: false; fields: Record<string, string> };
const clean = (value: unknown, max: number) => typeof value === "string"
  // deno-lint-ignore no-control-regex
  ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max + 1) : "";

export function validateNotice(body: Record<string, unknown>): Result {
  const fields: Record<string, string> = {};
  if (clean(body.fax_number, 10)) return { ok: false, fields: { form: "rejected" } };
  if ("files" in body || "attachments" in body) fields.files = "not_accepted";
  const rawUrl = clean(body.url, 2000);
  let url = "";
  try {
    const parsed = new URL(rawUrl);
    if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password || !parsed.hostname.includes(".") || rawUrl.length > 2000) throw new Error("url");
    url = parsed.href;
  } catch { fields.url = "exact_http_link_required"; }
  const explanation = clean(body.explanation, 5000);
  if (explanation.length < 20 || explanation.length > 5000) fields.explanation = "between_20_and_5000_characters";
  const withheld = body.identity_withheld === true;
  const category = withheld ? "child_safety" : (CATEGORIES as readonly string[]).includes(String(body.category)) ? String(body.category) : "other";
  const name = withheld ? "" : clean(body.name, 200);
  const email = withheld ? "" : clean(body.email, 254).toLowerCase();
  if (!withheld) {
    if (name.length < 2 || name.length > 200) fields.name = "required";
    if (email.length > 254 || !/^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email)) fields.email = "valid_email_required";
  }
  if (body.good_faith !== true) fields.good_faith = "required";
  const country = clean(body.country, 60);
  if (country.length > 60) fields.country = "too_long";
  if (Object.keys(fields).length) return { ok: false, fields };
  return { ok: true, notice: { url, explanation, category, country, name, email, identity_withheld: withheld, good_faith: true, language: body.language === "en" ? "en" : "sv" } };
}
