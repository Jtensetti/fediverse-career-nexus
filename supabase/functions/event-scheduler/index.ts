import { workerHandler } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

/** Daily: tell each host about the RSVPs their events received in the last 24 hours. */
Deno.serve(workerHandler(async () => {
  const db = serviceClient();
  const { data: rsvps, error } = await db.from("event_rsvps").select("events!inner(id, title, user_id)")
    .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()).eq("status", "attending");
  if (error) throw error;

  const hosts = new Map<string, Map<string, { title: string; count: number }>>();
  for (const { events } of rsvps || []) {
    // supabase-js types a to-one join as a list; the API returns one object.
    const event = events as unknown as { id: string; title: string; user_id: string };
    const own = hosts.get(event.user_id) ?? new Map();
    own.set(event.id, { title: event.title, count: (own.get(event.id)?.count ?? 0) + 1 });
    hosts.set(event.user_id, own);
  }
  const notifications = [...hosts].map(([recipient_id, own]) => {
    const events = [...own.values()], total = events.reduce((sum, event) => sum + event.count, 0);
    return { type: "event_rsvp_summary", recipient_id, object_type: "event", read: false,
      content: `You have ${total} new RSVP${total > 1 ? "s" : ""} for: ${events.map(event => `${event.title} (${event.count} new)`).join(", ")}` };
  });
  if (notifications.length) {
    const { error: notifyError } = await db.from("notifications").insert(notifications);
    if (notifyError) throw notifyError;
  }
  return jsonResponse({ success: true, rsvpNotifications: notifications.length });
}));
