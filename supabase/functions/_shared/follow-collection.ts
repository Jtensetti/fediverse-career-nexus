import { functionPath } from "./federation-urls.ts";
import { federationHeaders, jsonResponse, serviceClient } from "./local-actor.ts";

const PAGE_SIZE = 50, CONTEXT = "https://www.w3.org/ns/activitystreams", TYPE = "application/activity+json";

/** Public ActivityPub list of who follows a member, or whom a member follows on other servers. */
export const followCollection = (name: "followers" | "following", table: string, column: string, buildUrl: (username: string) => string) =>
  async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response(null, { headers: federationHeaders });
    if (req.method !== "GET") return jsonResponse({ error: "Method not allowed" }, 405);
    try {
      const url = new URL(req.url), [username] = functionPath(url, name) || [];
      if (!username) return jsonResponse({ error: "Invalid path" }, 404);
      const db = serviceClient();
      const { data: actor, error } = await db.from("actors").select("id, status")
        .eq("preferred_username", username).eq("is_remote", false).maybeSingle();
      if (error) throw error;
      if (!actor) return jsonResponse({ error: "Actor not found" }, 404);
      if (actor.status !== "active") return jsonResponse({ error: "Federation disabled" }, 410);

      const id = buildUrl(username), requested = Number(url.searchParams.get("page"));
      const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 100000) : 0;
      const accepted = (head: boolean) => db.from(table).select(column, head ? { count: "exact", head } : {})
        .eq("local_actor_id", actor.id).eq("status", "accepted");
      // Counted on its own: asking for a page past the end together with an exact count is an error in the database API.
      const { count, error: countError } = await accepted(true);
      if (countError) throw countError;
      const { data, error: listError } = page
        ? await accepted(false).order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1) : { data: [], error: null };
      if (listError) throw listError;
      const totalItems = count || 0;
      if (!page) return jsonResponse({ "@context": CONTEXT, id, type: "OrderedCollection", totalItems, first: `${id}?page=1` }, 200, TYPE);
      return jsonResponse({
        "@context": CONTEXT, id: `${id}?page=${page}`, type: "OrderedCollectionPage", partOf: id, totalItems,
        orderedItems: ((data || []) as unknown as Record<string, string>[]).map(row => row[column]),
        ...(page > 1 ? { prev: `${id}?page=${page - 1}` } : {}),
        ...(page * PAGE_SIZE < totalItems ? { next: `${id}?page=${page + 1}` } : {}),
      }, 200, TYPE);
    } catch (error) {
      console.error(`${name} lookup failed`, error);
      return jsonResponse({ error: "The list is temporarily unavailable" }, 503);
    }
  };
