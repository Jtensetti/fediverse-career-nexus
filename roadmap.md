# Roadmap — reliable sign-in (plan 2026-12-20)

Done 2026-12-20: evidence and failure table (docs/sign-in-reliability-2026-12-20.md), job-history and response-log clean-up, 7-day retention, privacy maintenance every 5 min, Bluesky logo, retry on Mastodon/Bluesky return pages with tests, memory note.

Done 2026-12-20 09:17 UTC: published f67cc153 (was the 9 December version); live proof of Try again on Mastodon, Bluesky, Google/Apple and email paths at phone and desktop size; email sign-in names an outage.

Open:
- [x] Bluesky sign-in start: works since the owner's change; 13:17-13:21 UTC the start answered 200 and reached Bluesky's approval address at phone and desktop size. Not confirmed: that Bluesky's page shows the Nolto name and logo (the page did not render in the test browser).
- [ ] Google sign-in fails for everyone since Nolto's own Google registration was entered (seen 13:17 UTC): Google answers `Error 400: redirect_uri_mismatch`. Waits on owner: add the exact return address `https://nolto.social/~oauth/callback` under Authorized redirect URIs for that Google client, then re-run the check.
- [ ] Default address for sign-in links still fediverse-career-newest.lovable.app. Waits on owner: Users -> Settings -> Advanced.
- [ ] Re-measure after 24 h and 7 days: no I/O alert, no 504 on token requests, job history < 50 MB. Waits on time.
- [ ] Real-account sign-in through each method, phone and desktop. Waits on owner.
- [x] Event attendees: parent-event visibility enforced in Lovable Cloud; isolated tests cover anonymous, owner, invitee, revoked invitation and connections.
- [x] Profile privacy: choices are owner-only in Lovable Cloud (2026-12-20); the profile page shows sections from the server's yes/no per section, live on nolto.social before the rule changed; isolated tests cover visitor, signed-out and owner.
- [ ] Re-check database pressure 21 and 27 December: no Disk IO alert after 2026-12-20 08:37 UTC (report in Files, database-check-2026-12-20). Waits on time.
- [x] Starter-pack member lists: signed-in members only in Lovable Cloud; isolated tests preserve public pack information and deny unverified sessions.
- [ ] Existing dependency audit fails on high/critical advisories, including dependencies with no compatible fix. Not expanded into unrelated authentication/library upgrades in this privacy-rule task.
- [ ] Internetkollen (2026-12-21): HTTP -> HTTPS upgrade (308) and `Referrer-Policy: same-origin` are in deploy/nolto-gateway.mjs with tests. Waits on owner: deploy the gateway (`npm run deploy` in deploy/), then re-test http://nolto.social. Also owner-only: CAA record in DNS, signing security.txt. Left as is on purpose: `frame-src https:` (events embed self-hosted Jitsi), `style-src 'unsafe-inline'`.
- [ ] Terms 2027-01-23 notice (2026-12-23): pages, notices and the dry-run-by-default `send-terms-notice` worker are in the repo; worker and ledger are live, frontend NOT published, no email sent. Audience by query: 28 accounts, 18 would receive (8 placeholder, 1 deleted, 1 unconfirmed). Waits on owner: go-ahead to publish and send. Open: the agent cannot call the worker with backend credentials, so the live worker has not been run even as a dry run; sending needs the `TERMS_NOTICE_SEND=2027-01-23` secret plus a backend-credentialed call (for example a one-off scheduled job).
