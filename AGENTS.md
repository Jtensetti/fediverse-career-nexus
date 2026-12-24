# Engineering rules

- Account-email links use `emailLinkOrigin()`/`confirmationLink()`: SITE_URL by default; a request Origin only if it exactly equals SITE_URL or an exact origin in EMAIL_LINK_ORIGINS (no www/apex/suffix inference) — a hostname sibling may be delegated elsewhere.
- Fresh installs replay the unchanged historical `supabase/migrations` chain from 20260104070751, then new Cloud-managed `drizzle/migrations` in journal order; never mirror or reapply managed changes in the historical chain. Pre-2026 files remain excluded in `supabase/legacy-migrations-2025/`; `npm run test:fresh-install` must pass.
- Event start/end times are free `HH:mm` inputs validated by `TIME_PATTERN`/`isValidLocalDateTime` — minute precision without silently shifting malformed or DST-skipped times.
- Honeypot IP blocks run in the Cloudflare gateway via the `ip-guard` function (GATEWAY_GUARD_SECRET, salted hashes only) and fail open; federation/API paths always bypass them so shared IPs never break delivery.

## Email test safety

Never run email-producing Auth tests (signup, reset, resend or magic links) against a hosted backend with fabricated recipients. Use local Supabase with Mailpit or mocked delivery. A localhost frontend does not isolate a hosted Auth backend. Use the digest worker's authorized `{ "dryRun": true }` mode for non-sending checks, and never enable mail schedules as part of a test.
- DSA cases live in `dsa_*` tables with no member or visitor access; all reads and writes go through the `dsa_*` database functions, and party-facing text is built only from `dsa_party_view` — reporter identity and notice text must never reach the affected side, by table, function or email.
- Install packages with npm and commit `package-lock.json`; never commit `bun.lock`. Packages only edge functions use go in `devDependencies`. CI fails otherwise.
