# Roadmap — reliable sign-in (plan 2026-12-20)

Done 2026-12-20: evidence and failure table (docs/sign-in-reliability-2026-12-20.md), job-history and response-log clean-up, 7-day retention, privacy maintenance every 5 min, Bluesky logo, retry on Mastodon/Bluesky return pages with tests, memory note.

Open:
- [ ] Bluesky sign-in start fails: Bluesky's server is refused when reading /oauth-client-metadata.json on nolto.social. Waits on owner: allow that path through bot protection at the DNS provider, then re-run the start check.
- [ ] Google approval screen names Lovable. Waits on owner: Nolto's own Google registration entered under the Google sign-in method.
- [ ] Default address for sign-in links still fediverse-career-newest.lovable.app. Waits on owner: Users -> Settings -> Advanced.
- [ ] Re-measure after 24 h and 7 days: no I/O alert, no 504 on token requests, job history < 50 MB. Waits on time.
- [ ] Real-account sign-in through each method, phone and desktop. Waits on owner.
- [ ] 3 open security findings on read rules (starter_pack_members, profile_section_visibility, event_rsvps). Waits on owner decision: narrowing them changes what visitors can see.
