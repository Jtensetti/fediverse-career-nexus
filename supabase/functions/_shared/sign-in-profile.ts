/** Profile details a member already published at their sign-in provider. */
import { remoteFetch, readJson } from './remote-fetch.ts';

const RESERVED = new Set(['admin', 'administrator', 'support', 'security', 'nolto', 'root', 'system', 'moderator']);
const PICTURE_HOSTS = { bluesky: /^cdn\.bsky\.app$/, google: /^lh[0-9]\.googleusercontent\.com$/ } as const;
export type PictureProvider = keyof typeof PICTURE_HOSTS;
export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

/** `alice.bsky.social` becomes `alice`; null when that is not a valid Nolto username. */
export function suggestedUsername(handle: unknown): string | null {
  if (typeof handle !== 'string') return null;
  const name = handle.toLowerCase().split('.')[0].replace(/-/g, '_').replace(/[^a-z0-9_]/g, '').slice(0, 30);
  return /^[a-z0-9_]{3,30}$/.test(name) && !RESERVED.has(name) ? name : null;
}

export function displayName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim();
  return name ? [...name].slice(0, 100).join('') : null;
}

/** Only the provider's own image host over HTTPS; anything else is ignored. */
export function pictureUrl(provider: PictureProvider, value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && PICTURE_HOSTS[provider].test(url.hostname) ? url.href : null;
  } catch { return null; }
}

/** The type is read from the file itself, never from the remote header or URL. */
export function imageType(bytes: Uint8Array): { mime: string; extension: string } | null {
  const at = (offset: number, ...values: number[]) => values.every((value, index) => bytes[offset + index] === value);
  if (at(0, 0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', extension: 'jpg' };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', extension: 'png' };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { mime: 'image/webp', extension: 'webp' };
  return null;
}

export function blueskyProfileUrl(did: string): string {
  if (!/^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]{1,253})$/.test(did)) throw new Error('Unsupported account identifier');
  return `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`;
}

/** Public profile only: no provider token is used or kept. */
export async function blueskyProfile(did: string, timeoutMs = 5000) {
  const data = await readJson(await remoteFetch(blueskyProfileUrl(did), {
    headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs),
  }), 64 * 1024);
  if (data?.did !== did) throw new Error('Profile does not match the signed-in account');
  return { handle: suggestedUsername(data.handle), name: displayName(data.displayName), picture: pictureUrl('bluesky', data.avatar) };
}

export async function fetchPicture(url: string) {
  const response = await remoteFetch(url, { headers: { Accept: 'image/jpeg,image/png,image/webp' } });
  const reader = response.body?.getReader();
  if (!response.ok || !reader) { await reader?.cancel(); throw new Error('Picture unavailable'); }
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_PICTURE_BYTES) throw new Error('Picture too large');
      chunks.push(value);
    }
  } finally { await reader.cancel(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const type = imageType(bytes);
  if (!type) throw new Error('Unsupported picture type');
  return { bytes, ...type };
}
