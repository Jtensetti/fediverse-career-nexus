/** Whether Nolto's own Cloudflare gateway sent this request. Compares in constant time. */
export function fromGateway(req: Request, secret: string | undefined): boolean {
  const given = req.headers.get("x-gateway-secret") ?? "";
  if (!secret || secret.length < 32 || given.length !== secret.length) return false;
  let difference = 0;
  for (let i = 0; i < secret.length; i++) difference |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return difference === 0;
}
