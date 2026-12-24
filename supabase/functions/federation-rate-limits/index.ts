import { adminHandler, HttpError, requestBody } from "../_shared/user-auth.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";

const PAGE = 1000, MAX_PAGES = 20;
type Server = { host: string; requests: number; latest: string };

/** Verified deliveries received from, and accepted by, each server. */
async function busiestServers(since: string, atLeast: number): Promise<Server[]> {
  const db = serviceClient(), servers = new Map<string, Server>();
  for (const [table, address, time] of [["federation_receipts", "actor_url", "received_at"], ["federation_deliveries", "inbox", "delivered_at"]]) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await db.from(table).select(`${address},${time}`).gte(time, since)
        .order(time).order(address).range(page * PAGE, (page + 1) * PAGE - 1);
      if (error) throw error;
      for (const row of (data || []) as unknown as Record<string, string>[]) {
        if (!URL.canParse(row[address])) continue;
        // Blocked domains are matched on the name without a port.
        const host = new URL(row[address]).hostname, known = servers.get(host);
        servers.set(host, { host, requests: (known?.requests || 0) + 1, latest: known && known.latest > row[time] ? known.latest : row[time] });
      }
      if ((data?.length || 0) < PAGE) break;
    }
  }
  return [...servers.values()].filter(server => server.requests >= atLeast).sort((a, b) => b.requests - a.requests).slice(0, 50);
}

Deno.serve(adminHandler(async req => {
  const { action, windowMinutes = 24 * 60, atLeast = 1 } = await requestBody(req, 4096);
  if (action !== "getServers") throw new HttpError(400, "Invalid action");
  if (!Number.isFinite(windowMinutes) || Number(windowMinutes) <= 0 || Number(windowMinutes) > 7 * 24 * 60) throw new HttpError(400, "Invalid window");
  if (!Number.isFinite(atLeast)) throw new HttpError(400, "Invalid threshold");
  return jsonResponse({ servers: await busiestServers(new Date(Date.now() - Number(windowMinutes) * 60 * 1000).toISOString(), Number(atLeast)) });
}));
