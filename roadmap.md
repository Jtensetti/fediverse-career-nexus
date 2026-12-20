# Roadmap — reliable sign-in (plan 2026-12-20)

Done 2026-12-20: evidence and failure table (docs/sign-in-reliability-2026-12-20.md), job-history and response-log clean-up, 7-day retention, privacy maintenance every 5 min, Bluesky logo, retry on Mastodon/Bluesky return pages with tests, memory note.

Done 2026-12-20 09:17 UTC: published f67cc153 (was the 9 December version); live proof of Try again on Mastodon, Bluesky, Google/Apple and email paths at phone and desktop size; email sign-in names an outage.

Open:
- [ ] (re-checked 09:15 UTC, still refused) Bluesky sign-in start fails: Bluesky's server is refused when reading /oauth-client-metadata.json on nolto.social. Waits on owner: allow that path through bot protection at the DNS provider, then re-run the start check.
- [ ] Google approval screen names Lovable. Waits on owner: Nolto's own Google registration entered under the Google sign-in method.
- [ ] Default address for sign-in links still fediverse-career-newest.lovable.app. Waits on owner: Users -> Settings -> Advanced.
- [ ] Re-measure after 24 h and 7 days: no I/O alert, no 504 on token requests, job history < 50 MB. Waits on time.
- [ ] Real-account sign-in through each method, phone and desktop. Waits on owner.
- [x] Event attendees: parent-event visibility enforced in Lovable Cloud; isolated tests cover anonymous, owner, invitee, revoked invitation and connections.
- [x] Profile privacy: choices are owner-only in Lovable Cloud (2026-12-20); the profile page shows sections from the server's yes/no per section, live on nolto.social before the rule changed; isolated tests cover visitor, signed-out and owner.
- [ ] Re-check database pressure 21 and 27 December: no Disk IO alert after 2026-12-20 08:37 UTC (report in Files, database-check-2026-12-20). Waits on time.
- [x] Starter-pack member lists: signed-in members only in Lovable Cloud; isolated tests preserve public pack information and deny unverified sessions.
- [ ] Existing dependency audit fails on high/critical advisories, including dependencies with no compatible fix. Not expanded into unrelated authentication/library upgrades in this privacy-rule task.
