import { HttpError, requestBody, userHandler } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

/** Reads the first column of a Mastodon follows export ("Account address,Show boosts,..."). */
function accounts(csv: string): string[] {
  const lines = csv.split(/\r?\n/).filter(line => line.trim());
  if (/account/i.test(lines[0] ?? "")) lines.shift();
  const found = new Map<string, string>();
  for (const line of lines) {
    const account = line.split(",")[0].trim().replace(/^"|"$/g, "").replace(/^@/, "");
    if (account.includes("@")) found.set(account.toLowerCase(), account);
  }
  return [...found.values()];
}

Deno.serve(userHandler(async (req, { user }) => {
  const { csv } = await requestBody(req, 65536);
  if (typeof csv !== "string" || !csv.trim()) throw new HttpError(400, "Empty CSV");
  const rows = accounts(csv);
  if (!rows.length) throw new HttpError(400, "No valid rows found");
  if (rows.length > 20) throw new HttpError(413, "Import at most 20 accounts per batch");

  const db = serviceClient();
  const { data: actor, error: actorError } = await db.from("actors").select("id").eq("user_id", user.id).eq("is_remote", false).maybeSingle();
  if (actorError) throw actorError;
  if (!actor) throw new HttpError(404, "Local actor not found");

  const errors: string[] = [];
  let skipped = 0;
  for (const acct of rows) {
    // send-follow does the lookup, limits and signing, so there is one path for new follows.
    const { error } = await db.functions.invoke("send-follow", {
      body: { acct, localActorId: actor.id }, headers: { Authorization: req.headers.get("Authorization")! },
    });
    if (!error) continue;
    skipped++;
    if (errors.length < 10) errors.push(`${acct}: ${error.message}`);
  }
  return jsonResponse({ success: true, total: rows.length, queued: rows.length - skipped, skipped, errors: errors.length ? errors : undefined });
}));
