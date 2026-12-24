import { buildActorUrl, buildFollowersUrl, buildProfilePageUrl, getFederationBaseUrl, isLocalUrl } from "./federation-urls.ts";
import { escapeHtml } from "./actor-document.ts";
export const PUBLIC = "https://www.w3.org/ns/activitystreams#Public";
export const CONTEXT = "https://www.w3.org/ns/activitystreams";
export type MentionTag = { type: "Mention"; href: string; name: string };
const objectUrl = (id: string) => `${getFederationBaseUrl()}/functions/v1/objects/${id}`;
const activityUrl = (id: string) => `${getFederationBaseUrl()}/functions/v1/activities/${id}`;
const hashtagUrl = (tag: string) => `${getFederationBaseUrl()}/search?q=${encodeURIComponent(`#${tag}`)}`;
/** One side of `@user` or `@user@server`; the same words are links on Nolto itself. */
export const MENTION = /(?<![\w@/])@([a-zA-Z0-9_](?:[a-zA-Z0-9_.-]*[a-zA-Z0-9_])?)(?:@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,}))?/g;
// Event announcements and older posts carry simple markup, which Nolto itself also shows as markup.
const TOKEN = new RegExp(`(<a href="https://[^"<>\\s]+"[^<>]*>[^<]*</a>|</?(?:strong|em|b|i|p|br) ?/?>|&(?:amp|lt|gt|quot|#39);)|(https?://[^\\s<>"'\`]+)|${MENTION.source}|(?<![\\w&/])#([\\p{L}\\p{N}_]+)`, "gu");

export function unwrap(content: any): any {
  return content?.type === "Create" && typeof content.object === "object" ? content.object : content;
}
export function isPublic(content: any): boolean {
  const object = unwrap(content);
  return [object?.to, object?.cc].flat().includes(PUBLIC);
}
/** Replies that were edited before December 2026 hold their text one level down. */
const noteText = (note: any): string => [note?.content, note?.content?.content].find(text => typeof text === "string") ?? "";
export const plainText = (content: any) => noteText(unwrap(content));

function link(href: string, text: string, attributes = "") {
  return `<a href="${escapeHtml(href)}"${attributes}>${escapeHtml(text)}</a>`;
}

/** Nolto's note composer stores plain text. Other servers expect HTML, with links they can follow. */
function noteHtml(text: string, mentions: Map<string, string>, hashtags: Map<string, string>) {
  let html = "", offset = 0;
  for (const match of text.matchAll(TOKEN)) {
    html += escapeHtml(text.slice(offset, match.index));
    offset = match.index + match[0].length;
    const [all, markup, address, , , hashtag] = match;
    if (markup?.startsWith("<a")) {
      const [, href, label] = /^<a href="([^"]+)"[^>]*>([^<]*)/.exec(markup)!;
      html += link(href.replaceAll("&amp;", "&"), label);
    } else if (markup) html += markup;
    else if (address) {
      const end = /[.,;:!?)}\]]+$/.exec(address)?.[0] ?? "";
      const url = end ? address.slice(0, -end.length) : address;
      html += link(url, url) + end;
    } else if (hashtag) {
      hashtags.set(hashtag.toLowerCase(), hashtag);
      html += link(hashtagUrl(hashtag), all, ' class="mention hashtag" rel="tag"');
    } else {
      const href = mentions.get(all.toLowerCase());
      html += href ? `<span class="h-card">${link(href, all, ' class="u-url mention"')}</span>` : escapeHtml(all);
    }
  }
  return `<p>${(html + escapeHtml(text.slice(offset))).replace(/\n/g, "<br>")}</p>`;
}

/** A row that resolveAddresses() has prepared, as other servers may read it. */
export function localObject(row: any, username: string) {
  const original = unwrap(row.content) || {};
  const quoted = row.type === "Announce" && typeof original.object === "string" ? original.object : null;
  const mentions: MentionTag[] = [original.tag ?? []].flat().filter((tag: any) => tag?.type === "Mention" && typeof tag.href === "string");
  const object: Record<string, unknown> = {
    ...original, id: objectUrl(row.id), attributedTo: buildActorUrl(username),
    published: row.published_at || row.created_at,
    // Whoever is named in the post, and nobody else, gets a copy besides the followers.
    to: [PUBLIC], cc: [...new Set([buildFollowersUrl(username), ...mentions.map(tag => tag.href)])],
    url: `${getFederationBaseUrl()}/post/${row.id}`,
  };
  for (const key of ["actor", "bto", "bcc", "rootPost", "object", "isQuoteRepost"]) delete object[key];
  if (["Note", "Question"].includes(original.type) || quoted) {
    const hashtags = new Map<string, string>();
    object.type = quoted ? "Note" : original.type;
    const profile = (href: string) => isLocalUrl(href) ? buildProfilePageUrl(href.split("/").pop()!) : href;
    object.content = noteHtml(noteText(original), new Map(mentions.map(tag => [tag.name.toLowerCase(), profile(tag.href)])), hashtags)
      + (quoted ? `<p class="quote-inline">RE: ${link(quoted, quoted)}</p>` : "");
    object.tag = [...mentions,
      ...[...hashtags.values()].map(tag => ({ type: "Hashtag", href: hashtagUrl(tag), name: `#${tag}` })),
      ...(quoted ? [{ type: "Link", mediaType: 'application/ld+json; profile="https://www.w3.org/ns/activitystreams"', href: quoted, name: `RE: ${quoted}` }] : [])];
    if (quoted) Object.assign(object, { quoteUrl: quoted, quoteUri: quoted, _misskey_quote: quoted });
  }
  return object;
}

/** A repost without a comment is only a pointer, so it has no object of its own. */
export const isBareRepost = (row: any) => row.type === "Announce" && !noteText(row.content);

export function localActivity(row: any, username: string, kind: "Create" | "Update" | "Delete" = "Create", activityId: string = row.id): Record<string, any> {
  const envelope = { "@context": CONTEXT, id: activityUrl(activityId), actor: buildActorUrl(username) };
  const object = localObject(row, username);
  const { to, cc, published } = object;
  if (isBareRepost(row)) {
    const announce = { ...envelope, id: activityUrl(row.id), type: "Announce", published, to, cc, object: row.content.object };
    return kind === "Delete" ? { ...envelope, type: "Undo", to, cc, object: announce } : announce;
  }
  return { ...envelope, type: kind, to, cc, ...(kind === "Create" ? { published } : {}),
    object: kind === "Delete" ? { id: object.id, type: "Tombstone", formerType: object.type } : object };
}
