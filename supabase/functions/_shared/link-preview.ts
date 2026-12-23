/** Reads preview details from a page we do not control. Work grows linearly with the page size. */
const TAGS = /<(meta|link|img|title)\b([^<>]{0,4096})>([^<]{0,1000})/gi;
const ATTRIBUTES = /([a-z:-]{1,40})\s{0,20}=\s{0,20}(?:"([^"]*)"|'([^']*)'|([^\s"']+))/gi;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const FEATURED = /hero|featured|banner|cover|thumbnail|og-image|post-image|article-image/i;
const ICON_SIZE = /^(?:192|180|152|144|128|120|114|96)/;

function decode(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,4}));/gi, (match, decimal, hex, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? match;
    const code = decimal ? Number(decimal) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  }).trim().slice(0, 1000);
}

export function pageDetails(html: string) {
  const found = new Map<string, string>();
  const keep = (key: string, value: string | undefined) => {
    const text = value && decode(value);
    if (text && !found.has(key)) found.set(key, text);
  };
  for (const [, tag, source, text] of html.matchAll(TAGS)) {
    const name = tag.toLowerCase();
    if (name === "title") { keep("title", text); continue; }
    const attributes: Record<string, string> = {};
    for (const [, key, double, single, bare] of source.matchAll(ATTRIBUTES)) attributes[key.toLowerCase()] ??= double ?? single ?? bare;
    if (name === "meta") {
      for (const key of [attributes.property, attributes.name, attributes.itemprop && `itemprop:${attributes.itemprop}`]) {
        if (key) keep(key.toLowerCase(), attributes.content);
      }
    } else if (name === "link") {
      for (const rel of (attributes.rel || "").toLowerCase().split(/\s+/)) {
        if (rel !== "icon" || ICON_SIZE.test(attributes.sizes || "")) keep(`rel:${rel}`, attributes.href);
      }
    } else if (FEATURED.test(attributes.class || "")) keep("featured", attributes.src);
  }
  const first = (...keys: string[]) => keys.map(key => found.get(key)).find(Boolean);
  return {
    title: first("og:title", "twitter:title", "title"),
    description: first("og:description", "twitter:description", "description"),
    image: first("og:image", "og:image:secure_url", "twitter:image", "twitter:image:src", "itemprop:image", "rel:image_src",
      "rel:apple-touch-icon", "rel:apple-touch-icon-precomposed", "rel:icon", "featured"),
    siteName: first("og:site_name"),
  };
}
