// `npm audit --audit-level=high`, with dated exceptions for advisories that have no usable fix.
// An exception stops working after its date, so it has to be looked at again.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const EXCEPTIONS = {
  'GHSA-mrhx-c7xc-m3w5': {
    package: 'zod', until: '2027-03-31',
    // No zod 3 release is patched, and every published @atproto package requires zod 3. The advisory needs a huge
    // list checked against a size rule. Bluesky responses are cut off at 2 MB before they are validated
    // (supabase/functions/_shared/atproto-fetch.ts), and Nolto's own schemas only check short form fields.
    reason: '@atproto/* requires zod 3, which has no patched release',
  },
  // The plain-text version of account emails (auth-email-hook) is made by html-to-text, whose parser requires domutils 3.
  // Both advisories need huge or hostile documents; the only input is Nolto's own six short templates.
  ...Object.fromEntries(['GHSA-42h4-gpjh-8xhf', 'GHSA-67qx-9g9r-35qr'].map(id => [id, {
    package: 'domutils', until: '2027-03-31', reason: 'only reads our own email templates; its parser requires domutils 3',
  }])),
};

export function unexplained(report, today, exceptions = EXCEPTIONS) {
  if (!report?.vulnerabilities) throw new Error('npm audit gave no result');
  const found = Object.values(report.vulnerabilities).flatMap(item => item.via).filter(via => typeof via === 'object' && ['high', 'critical'].includes(via.severity));
  return [...new Map(found.map(via => [via.url, via])).values()].filter(via => {
    const exception = exceptions[via.url.split('/').at(-1)];
    return !exception || exception.package !== via.name || today > exception.until;
  }).map(via => `${via.severity}: ${via.name} ${via.range} ${via.title} (${via.url})`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { stdout } = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const problems = unexplained(JSON.parse(stdout), new Date().toISOString().slice(0, 10));
  for (const [id, { package: name, reason, until }] of Object.entries(EXCEPTIONS)) console.log(`Accepted until ${until}: ${name} ${id} (${reason})`);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  console.log('No other high or critical advisories.');
}
