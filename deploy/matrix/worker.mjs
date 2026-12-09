import { Container, getContainer } from '@cloudflare/containers';
import { routeMatrix } from './routes.mjs';

export class Synapse extends Container {
  defaultPort = 8008;
  pingEndpoint = 'container/health';
  sleepAfter = '15m';
  enableInternet = true;

  constructor(ctx, env) {
    super(ctx, env);
    this.envVars = { NOLTO_DOMAIN: env.NOLTO_DOMAIN, MATRIX_SECRETS: env.MATRIX_SECRETS };
  }
}

export default {
  fetch(request, env) {
    return routeMatrix(request, env, () => getContainer(env.HOMESERVER, 'synapse'));
  },
  async scheduled(_event, env) {
    // Outbound federation retries and push notifications also run between visits.
    if (env.MATRIX_PUBLISHED === 'true') {
      const response = await getContainer(env.HOMESERVER, 'synapse').fetch('http://container/health');
      if (!response.ok) throw new Error('Matrix homeserver health check failed');
    }
  },
};
