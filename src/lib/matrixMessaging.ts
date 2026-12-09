// Only an operator's same-origin discovery document can enable this option.
// The homeserver API and Element run on separate origins under the Nolto domain.
export async function discoverMatrix(hostname: string, signal?: AbortSignal): Promise<string | null> {
  const domain = hostname.replace(/^www\./, '');
  const response = await fetch('/.well-known/matrix/client', {
    signal, credentials: 'omit', redirect: 'error', headers: { Accept: 'application/json' },
  });
  if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return null;
  }
  const discovery = await response.json();
  const webClient = `https://chat.${domain}`;
  return discovery?.['m.homeserver']?.base_url === `https://matrix.${domain}` &&
    discovery?.['social.nolto.web_client'] === webClient ? webClient : null;
}

export function matrixChatLink(webClient: string, input: string): string | null {
  const address = input.trim();
  if (!address) return webClient;
  const parts = /^@[^:\s]+:([a-z\d.-]+(?::\d+)?|\[[a-f\d:.]+\](?::\d+)?)$/i.exec(address);
  if (!parts || new TextEncoder().encode(address).length > 255) return null;
  try {
    // URL also checks IPv6 syntax and the port range. Only the fragment of
    // our own Element URL changes, including for federated recipients.
    new URL(`https://${parts[1]}`);
    return `${webClient}/#/user/${encodeURIComponent(address)}?action=chat`;
  } catch {
    return null;
  }
}
