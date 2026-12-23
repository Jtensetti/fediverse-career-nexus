// Shared by the DSA notice, case-link and mail functions.
export const DSA_CONTACT = "jtensetti@protonmail.com";
const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join("");
const base64url = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hmac = async (secret: string, value: string) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
};
export const sha256Hex = async (value: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
/** A keyed hash, so neither an address nor a mailbox is stored for request limiting. */
export const rateKey = async (secret: string, scope: string, value: string) => `${scope}:${hex(await hmac(secret, `dsa-rate\n${scope}\n${value}`)).slice(0, 48)}`;
/** The link token for one queued message. It is the same on every retry, so a retried email is identical; only its hash is stored. */
export const linkToken = async (secret: string, outboxId: string) => base64url(await hmac(secret, `dsa-link\n${outboxId}`));
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
