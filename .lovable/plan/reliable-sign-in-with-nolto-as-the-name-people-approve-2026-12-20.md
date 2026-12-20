# Reliable sign-in, with Nolto as the name people approve

Same scope as before: sign-in must stop failing, every listed method must work (Google, Apple, Mastodon, Bluesky, email), and approval screens must say Nolto with the mammoth. This version goes deeper on evidence and proof, and adds no features.

## What is measured today

- Sign-in methods switched on: Google, Apple, email. Microsoft is off and stays out of scope.
- Bluesky reports ready and already presents itself as "Nolto", without a logo. Mastodon already registers as "Nolto"; Mastodon has no logo field.
- The database ran out of its disk read/write budget again today at 04:23 UTC. The same alert on 7 December came with sign-ins hanging 35 seconds and then failing.
- The load does not come from sign-in code:
  - Background-job run history is 728 MB of a 941 MB database, with rows back to 21 September, although a clean-up job has existed since 7 December.
  - An internal clean-up of the outgoing-request response log averages 13.8 seconds per run and is by far the largest share of all database time. That table is 179 MB and holds 14 rows.
  - Two jobs run every minute; about one run in eight has failed (roughly 16,000 each).
- Not measured: the sign-in request logs returned nothing when queried today, so no single failed sign-in from today is identified. The link between the failures and the database pressure rests on 7 December plus today's alert.

## Step 1 - Evidence before any change

1. Get the sign-in request logs readable, then list every failed sign-in request of the past days by method, step, status and response time. If the logs stay empty, say so and fall back to the function logs and a browser capture.
2. Capture the real redirect chain for each method from nolto.social, on phone and desktop sizes, up to the provider's own page. No credentials are entered and no email is sent.
3. Read the failed job runs' error messages and the clean-up function, so the cause of the failed runs and the uncleaned history is named, not assumed.
4. Write down a failure table: method, step where it breaks, cause, evidence. Fixes below are only kept for causes this table confirms.

## Step 2 - Remove the cause of the failures

1. Repair the history clean-up so only recent days are kept, and clear the old rows once. These are operating logs, not user data.
2. Shrink the outgoing-request response log so its internal clean-up is fast again.
3. Run privacy maintenance every five minutes (288 runs a day) instead of every minute (1,440). Delivery to other servers stays every minute so posts are not delayed.
4. Fix whatever makes one run in eight fail, once step 1 names it.
5. Re-measure after 24 hours and after 7 days. Only if the limit is still reached: show the cost of a larger database size before changing it.

## Step 3 - Nolto and the mammoth on the approval screens

The name on Google's and Apple's screens comes from whose developer account the sign-in runs through. Google currently runs through Lovable's shared account, so it says Lovable. Code cannot change that; it needs Nolto's own accounts, which only the owner can create.

Google (owner does, guided step by step):
1. Create a sign-in client in Google Cloud: app name Nolto, mammoth logo, domain nolto.social, privacy policy and terms links.
2. Enter the return address shown under Users -> Settings -> Sign in methods -> Google -> "Your own credentials".
3. Paste client ID and secret on that same page, never in chat.
4. Set the app to production at Google. Google normally reviews a logo before showing it; how long that takes is not checked yet and is looked up in Google's own policy first.

Apple:
- The displayed name comes from the registration at Apple and needs an Apple developer membership, which is paid. Whether Apple currently runs on Lovable's or Nolto's own registration is not visible from here.
- Before any switch: count how many existing accounts sign in with Apple, and check in Apple's documentation whether a person keeps the same identity when the registration changes owner. If not, the switch waits until those accounts have a second way in.
- The Apple secret expires every 6 months; a renewal date is recorded.

Bluesky (built here): add the mammoth logo to the description Nolto shows Bluesky.

Owner setting: the default address for sign-in links still points to fediverse-career-newest.lovable.app. Change it to https://nolto.social under Users -> Settings -> Advanced.

Cutover safety: the current Google set-up stays live until the Nolto client has completed one real sign-in. Existing Google accounts must land in the same Nolto account afterwards; that is checked by comparing the number of linked identities before and after, with no duplicates.

## Step 4 - Each method fails gracefully

- Google and Apple already offer "Try again" when the service is briefly unavailable; unchanged.
- Mastodon, Bluesky and email get the same behaviour, only for the causes step 1 confirms. A one-time code is never sent twice.
- Nothing else about the look changes.

## How we know it is right

- No disk read/write alert for 7 consecutive days.
- Job history under 50 MB with no row older than 7 days; response-log clean-up averaging under 100 ms; failed job runs at zero or each one explained.
- Sign-in token requests: no 504 responses and 95% answered within 1 second over 7 days.
- Every method goes from signed-out to signed-in on nolto.social, phone and desktop, with a real account. The owner does the final approval tap; screenshots show "Nolto" and the mammoth on Google and Bluesky, and on Apple once its registration exists.
- Tests that inject a slow or failing server pass for every return page; no real email and no invented accounts against the live service.
- Each line of the failure table from step 1 is either closed with evidence or listed as still open.

## Technical details

- Measurements: `cron.job_run_details` 728 MB, 269,611 rows, oldest 2026-09-21, 34,669 failed. `net._http_response` 179 MB, 14 live rows, never autovacuumed; pg_net 0.19.5, ttl 6 hours; its TTL delete: 136,426 calls, mean 13.8 s. Memory 76%, connections 18/60.
- Every-minute jobs: `nolto-federation-delivery`, `nolto-privacy-maintenance`. `nolto-cron-history-retention` calls `nolto_maintenance.prune_cron_history()`, which is not in the repo migrations; its definition is read first.
- Tools: pg_stat_statements, `cron.job_run_details`, EXPLAIN (ANALYZE, BUFFERS), table and index sizes, database health metrics; gateway and auth log queries grouped by path, status and latency; Playwright for the redirect chains; `/auth/v1/settings` and the Bluesky client metadata endpoint; `scripts/check-gateway.mjs`.
- Primary references read before acting: Google's OAuth consent-screen and brand-verification policy, Apple's Sign in with Apple documentation on team-scoped identifiers, the AT Protocol OAuth client-metadata spec (`logo_uri`), the Mastodon apps API.
- Changes ship as a versioned migration, pass `npm run test:fresh-install`, and are applied before dependent code. No grants widened, RLS untouched.
- Bluesky: `logo_uri` in `atprotoMetadata` (`supabase/functions/_shared/atproto-policy.ts`) and the public `oauth-client-metadata.json`; PKCE/PAR/DPoP and DID validation untouched.
- Retry work: `src/pages/auth/AuthCallback.tsx`, `src/pages/auth/AtprotoCallback.tsx`, password sign-in in `src/pages/auth/Auth.tsx`. MFA gate and same-tab return preserved. `SocialSignIn`, `socialLogin.ts`, `socialCallbackAuth.ts` unchanged.
- The memory note on the return address still names samverkan.se and is corrected to nolto.social.
