# Sign-in reliability review, 20 December 2026

Evidence was taken from the database's own statistics, the scheduler's run history, the function logs and recorded redirect chains from `https://nolto.social/auth` at desktop (1280x1800) and phone (390x844) sizes. No credentials were entered, no email was sent and no account was created.

## Failure table

| Method | Step | Result | Cause | Evidence |
| --- | --- | --- | --- | --- |
| All | Session issue and refresh | Intermittent 35 s waits ending in HTTP 504 (7 December) | Database out of disk read/write budget | I/O alerts 7 December 04:59 and 20 December 04:23 UTC; all failed scheduler runs since 6 November are `job startup timeout` |
| Google | Start to Google's page | Works | - | `/~oauth/initiate` 302, broker 302, Google 200; Google's page names Lovable |
| Apple | Start to Apple's page | Works | - | Apple 200; Apple's page names Nolto |
| Mastodon | Start to the remote server | Works | - | 302 to `mastodon.social/oauth/authorize` |
| Bluesky | Start | Fails every time | Bluesky's server is refused (`Forbidden`) when it reads `https://nolto.social/oauth-client-metadata.json` | PAR answers `invalid_client_metadata ... Forbidden`; function log stage `authorize`; the same file answers 200 from other networks with every tested client |
| Email | Sign-in | Not exercised against the live service | - | Project rule: no hosted email-producing or fabricated-recipient tests |

The sign-in request logs of the hosting gateway returned no rows for any time range on this date, so individual failed requests after 7 December are not identified.

## Database load, before and after

| Measure | Before | After (same day) |
| --- | --- | --- |
| Database size | 941 MB | 34 MB |
| `cron.job_run_details` | 728 MB, 269,611 rows from 21 September, 34,669 failed | 32 kB |
| `net._http_response` | 179 MB, 14 live rows; its TTL delete averaged 13.8 s over 136,426 calls | 48 kB |
| Privacy maintenance | every minute (1,440 runs a day) | every five minutes (288 runs a day) |
| History retention | 90 days, succeeded rows only, 500 rows per pass | 7 days, all rows, one statement a night |

The two tables were cleared once. They are operating logs; no user data was touched. `scripts/configure-cloud-jobs.sql` and `scripts/configure-cron-history-retention.sql` hold the new schedules.

## Linked identities at the time of the review

Email 23, Google 5 (last used 15 November), Apple 0. Moving Apple to another registration therefore cannot detach an existing account.

## Open

- Bluesky: the refusal happens before Nolto's gateway code and is not reproducible from other networks. Check the security events for `/oauth-client-metadata.json` in the DNS provider for nolto.social and let that one path through its bot protection.
- Google's page names Lovable until Nolto's own Google registration is entered under the Google sign-in method.
- Acceptance numbers (no I/O alert for 7 days, no 504 on token requests, 95% within 1 s) can only be read after the measuring period.
- A real-account sign-in through each method has to be done by the owner.

## Code changes

- Mastodon and Bluesky return pages offer "Try again" when only the last step, opening the Nolto session, is temporarily unreachable. The provider's one-time code is never sent twice; any other failure asks for a new start. Covered by `scripts/auth-journey.test.mjs`.
- Bluesky client metadata carries `logo_uri` (`/favicon.png`, the mascot).

## Release proof, 20 December 2026, 09:13-09:20 UTC

Taken from `https://[REDACTED]`, the raw gateway logs and each provider's own answer after publishing. Nothing here is read from the preview.

Before: the live site was the 9 December publication (`184082ae`), 11 commits behind. Three sign-in files differed, so the "Try again" step on the Mastodon and Bluesky return pages and the Bluesky logo had not reached visitors. Published 09:17:12 UTC at `f67cc153`; the live entry file changed and `/oauth-client-metadata.json` now carries `logo_uri`.

| Method | Check on the live site, desktop 1280x1800 and phone 390x844 | Result |
| --- | --- | --- |
| Mastodon | Return page with a simulated 504 on the session step | Closed: "Try again" shown, one-time code sent once |
| Bluesky | Return page with a simulated 504 on the session step | Closed: "Try again" shown, one-time code sent once, address cleaned |
| Bluesky | Start | Open: 09:15:13 UTC Bluesky's server answered `invalid_client_metadata ... Forbidden` for `/oauth-client-metadata.json`; the file answers 200 from this network. Owner: allow that path through bot protection at the DNS provider |
| Google, Apple | Return page with a simulated 504 on session verification | Closed: "Try again" shown, tokens removed from the address |
| Google | Start to Google's approval page | Works; the page names Lovable. Open, owner: Nolto's own Google registration |
| Apple | Start to Apple's page | Works; the page names Nolto |
| Mastodon | Start to the remote server | Works |
| Email | Sign-in with a simulated 504 | Closed: the outage is named, email and password stay, one attempt, no automatic resubmission |

Email sign-in previously showed the same message for a wrong password and an unreachable service. Tests in `scripts/auth-journey.test.mjs` cover the unreachable, unconfirmed and unknown outcomes. No hosted email-producing call was made; the simulated answers were injected in the browser.

Gateway log, 09:16-09:20 UTC: 23 sign-in requests, all 200, slowest 0.31 s. Six hours before: 33 requests, slowest 0.43 s, no timeouts. Database 34 MB, 47 scheduled runs since the clean-up, none failed.

Still open: a real-account sign-in per method (owner); the default address for sign-in links is still `fediverse-career-newest.lovable.app` and is changed by the owner under Users -> Settings -> Advanced; the 7-day numbers are read on 27 December.

## Re-check of every method, 20 December 2026, 13:17-13:21 UTC

Live site, signed out, phone (390x844) and desktop (1280x1800) size. Each button was followed to the provider's own page; no real account was used.

| Method | Result |
| --- | --- |
| Email | Works: a wrong password is refused in 0.08-0.23 s (`POST /auth/v1/token` 400), the typed address is kept |
| Apple | Works: reaches Apple's page, which names Nolto |
| Mastodon | Works: reaches the chosen server's sign-in page |
| Bluesky | Start now works: `atproto-auth` 200 and Bluesky's `/oauth/authorize` reached. The page's Nolto name and logo are not confirmed, because Bluesky's page did not render in the test browser |
| Google | Fails for everyone: Google answers `Error 400: redirect_uri_mismatch` for the return address `https://nolto.social/~oauth/callback`, which Nolto's new Google client does not list. Owner: add that exact address under Authorized redirect URIs |

Backend up (auth 40 ms, database 51 ms). No 504 on sign-in requests in the previous 4 hours.
