import { outboundBudget, requestAddress } from "../_shared/outbound-budget.ts";
import { HttpError } from "../_shared/user-auth.ts";
import { serviceClient, federationHeaders, jsonResponse } from "../_shared/local-actor.ts";
import { readBytes, remoteFetch, remoteUrl } from "../_shared/remote-fetch.ts";

const MAX_BYTES = 5 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: federationHeaders });
  if (req.method !== "GET" && req.method !== "HEAD") return jsonResponse({ error: "Method not allowed" }, 405);
  try {
    const input = new URL(req.url).searchParams.get("url");
    if (!input || input.length > 2048) return jsonResponse({ error: "Invalid URL" }, 400);
    const url = remoteUrl(input);
    await outboundBudget(serviceClient(), "proxy-media", requestAddress(req), 300, 15000);
    const response = await remoteFetch(url.href, { headers: { Accept: [...imageTypes].join(",") } });
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (!response.ok || !type || !imageTypes.has(type)) {
      await response.body?.cancel();
      return jsonResponse({ error: "Image unavailable" }, 422);
    }
    const bytes = await readBytes(response, MAX_BYTES);
    return new Response(req.method === "HEAD" ? null : bytes, { headers: {
      ...federationHeaders, "Content-Type": type, "Cache-Control": "public, max-age=3600",
      "Content-Security-Policy": "default-src 'none'; sandbox", "Referrer-Policy": "no-referrer",
    } });
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse({ error: error.message }, error.status);
    if (error instanceof RangeError) return jsonResponse({ error: "Image too large" }, 413);
    return jsonResponse({ error: "Image unavailable" }, 422);
  }
});
