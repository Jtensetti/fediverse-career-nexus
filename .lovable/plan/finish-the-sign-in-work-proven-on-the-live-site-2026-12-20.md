# Finish the sign-in work, proven on the live site

## The request, rewritten

Make what visitors on nolto.social actually get match what was fixed, and prove it per sign-in method. Start from the live site, the raw request logs and each provider's own answer, not from the earlier report. Close every open row in the failure table with evidence taken from the live site after publishing, or list it as open with the exact reason and who can act. Add nothing beyond sign-in.

## Evidence gathered now

- Live site: published 9 December (version `184082ae`). The saved code is 11 changes ahead. For sign-in, exactly three files differ: the Mastodon return page, the Bluesky return page and the public Bluesky sign-in file. So "Try again" on those two pages and the Bluesky logo are not live. The Google and Apple return page is identical live and saved.
- Raw request logs, last 6 hours: 33 sign-in requests, all answered, slowest 0.43 s, no timeouts.
- Database: 34 MB, 47 background runs since the clean-up, none failed.
- Google and Apple start checks from nolto.social pass. Accounts: email 23, Google 5, Apple 0.
- Email sign-in gives the same "sign-in failed" message for a wrong password and for a service outage.
- The default address for sign-in links is still fediverse-career-newest.lovable.app. The settings I can reach do not include this field.
- Bluesky: earlier today Bluesky's server was refused when reading Nolto's public sign-in file; from here the file answers normally. Not re-tested since.

## Steps

1. Bluesky: repeat the start request exactly as Bluesky's server receives it and keep its raw answer with a timestamp. Passing closes the row. A refusal gives you the time and path to match in your DNS provider's security events.
2. Email sign-in: when the service cannot be reached, say so and ask to try again, keeping what was typed. Wrong password and unconfirmed email keep their messages. One test per outcome, with a simulated service.
3. Run every check the project requires before release.
4. Publish.
5. Prove the release on nolto.social at phone and desktop size:
   - the live files are the new ones, and the Bluesky file carries the logo;
   - with a simulated outage on the last step, the Mastodon, Bluesky, Google/Apple and email paths each offer "Try again", and the one-time code is sent once only;
   - Google, Apple and Mastodon still reach their approval pages; screenshots record what name and logo each shows.
6. Read the raw request logs for the hour after publishing: no timeouts, no new error type.
7. Rewrite the failure table from this evidence only, each row closed with its proof or open with its reason.

## Needs you (I cannot do these)

- Google naming Nolto with the mascot: Nolto's own Google registration, entered under Users -> Settings -> Sign in methods -> Google. Apple already names Nolto.
- Default address for sign-in links: set to https://nolto.social under Users -> Settings.
- If step 1 is still refused: let `/oauth-client-metadata.json` through bot protection at your DNS provider.
- One real sign-in per method with your own account after publishing; nothing else can confirm the full round trip.

## How we know it is right

- The live site serves the new version; each claim above is read from nolto.social, not from the preview.
- Every simulated outage ends in "Try again" and a completed sign-in on the second attempt in tests, with exactly one use of the one-time code.
- All required checks pass unchanged; none is loosened.
- No sign-in request times out in the hour after release; the 7-day target (no timeouts, 95% within 1 s, no disk alert) is read on 27 December.
- Anything not proven is listed as open.

## Not included

Microsoft sign-in, the profile privacy rule, the dependency audit, database changes.

## Technical details

- `src/pages/auth/Auth.tsx` `handleSignIn`: `isAuthRetryableFetchError(error)` -> new `auth.signInUnavailable` in all 8 locales; no automatic resubmission of credentials.
- Tests: `scripts/auth-journey.test.mjs` (mocked backend). No hosted email-producing calls, no fabricated recipients.
- Bluesky: local Deno PAR reproduction with the deployed `atproto-auth` policy; record `error`/`error_description` only.
- Release proof: Playwright against `https://nolto.social` with `page.route` returning 504 for `/auth/v1/verify`, `/auth/v1/user` and `/auth/v1/token`; compare the live bundle names and `logo_uri` before and after; `publish_settings` for the published version; `scripts/check-social-sign-in.mjs`, `check-gateway.mjs`.
- Logs: `edge_logs` grouped by method, path, status, max latency; `/token` classified by grant type label only.
- Checks: `check:source`, type check, `npm test`, `check:edge`, production build. No migrations, no schedule or auth-setting changes.
