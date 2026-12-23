import { outboundBudget } from "../_shared/outbound-budget.ts";
import { jsonResponse, serviceClient } from "../_shared/local-actor.ts";
import { remoteUrl, remoteFetch, readBody } from "../_shared/remote-fetch.ts";
import { requestBody, userHandler } from "../_shared/user-auth.ts";
import { pageDetails } from "../_shared/link-preview.ts";

type Preview = { url: string; domain: string } & Partial<ReturnType<typeof pageDetails>>;
// Per instance; empty after a cold start.
const cache = new Map<string, { data: Preview; expires: number }>();
const CACHE_TTL = 60 * 60 * 1000;

function imageUrl(page: string, image: string | undefined): string | undefined {
  if (!image) return undefined;
  try { return remoteUrl(new URL(image, page).href).href; } catch { return undefined; }
}

Deno.serve(userHandler(async (req, { user }) => {
  await outboundBudget(serviceClient(), "fetch-link-preview", user.id, 30);
  const { url } = await requestBody(req, 4096);
  let domain: string;
  try { domain = remoteUrl(String(url)).hostname.replace(/^www\./, ""); }
  catch { return jsonResponse({ success: false, error: "Invalid URL" }, 400); }
  const page = String(url), cached = cache.get(page);
  if (cached && cached.expires > Date.now()) return jsonResponse({ success: true, data: cached.data });
  try {
    const response = await remoteFetch(page, { headers: {
      Accept: "text/html,application/xhtml+xml", "User-Agent": "NoltoLinkPreview/1.0 (+https://nolto.social)",
    } });
    if (!response.ok || !/text\/html|application\/xhtml/.test(response.headers.get("content-type") || "")) {
      await response.body?.cancel();
      return jsonResponse({ success: true, data: { url: page, domain } });
    }
    const details = pageDetails(await readBody(response, 512 * 1024));
    const data = { url: page, domain, ...details, image: imageUrl(page, details.image) };
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(page, { data, expires: Date.now() + CACHE_TTL });
    return jsonResponse({ success: true, data });
  } catch {
    // The link itself is still useful when the page cannot be read.
    return jsonResponse({ success: true, data: { url: page, domain } });
  }
}));
