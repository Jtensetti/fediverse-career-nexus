function json(request, data, discovery = false) {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (discovery) headers['Access-Control-Allow-Origin'] = '*';
  return new Response(request.method === 'HEAD' ? null : JSON.stringify(data), { headers });
}

export async function routeMatrix(request, env, homeserver) {
  const url = new URL(request.url);
  const domain = env.NOLTO_DOMAIN;
  const api = `https://matrix.${domain}`;
  const chat = `https://chat.${domain}`;
  const homeserverInfo = { base_url: api, server_name: domain };
  const read = request.method === 'GET' || request.method === 'HEAD';
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

  if (url.origin === `https://${domain}`) {
    if (!read || env.MATRIX_PUBLISHED !== 'true') return missing();
    if (url.pathname === '/.well-known/matrix/server') {
      return json(request, { 'm.server': `matrix.${domain}:443` }, true);
    }
    if (url.pathname === '/.well-known/matrix/client') {
      return json(request, { 'm.homeserver': { base_url: api }, 'social.nolto.web_client': chat }, true);
    }
    return missing();
  }

  if (url.origin === chat && read) {
    if (url.pathname === '/config.json' || url.pathname === `/config.chat.${domain}.json`) {
      return json(request, {
        brand: 'Nolto', default_server_config: { 'm.homeserver': homeserverInfo },
        disable_custom_urls: true, disable_guests: true, mobile_guide_toast: false, permalink_prefix: chat,
        integrations_ui_url: '', integrations_rest_url: '', integrations_widgets_urls: [],
        room_directory: { servers: [domain] }, sso_redirect_options: { immediate: true },
      });
    }
    const asset = await env.ELEMENT.fetch(request);
    const response = new Response(asset.body, asset);
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
    return response;
  }

  if (url.origin !== api ||
      !(url.pathname.startsWith('/_matrix/') || url.pathname.startsWith('/_synapse/client/'))) return missing();

  const headers = new Headers(request.headers);
  for (const name of ['forwarded', 'x-forwarded-host', 'x-forwarded-for', 'cf-container-target-port']) headers.delete(name);
  headers.set('X-Forwarded-Proto', 'https');
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) headers.set('X-Forwarded-For', ip);
  // Cloudflare terminates public TLS. Its internal container port accepts HTTP.
  url.protocol = 'http:';
  const internal = new Request(url, request);
  const upstream = await homeserver().fetch(new Request(internal, { headers, redirect: 'manual' }));
  const response = new Response(upstream.body, upstream);
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  return response;
}
