# Finish the sign-in work: what was missed

## What I found today (checked just now)

- The live site on nolto.social is still the version published on 9 December. Today's sign-in fixes are saved but not live: the "Try again" step on the Mastodon and Bluesky return pages, and the Nolto logo for Bluesky's approval screen (the live Bluesky file has no logo entry).
- The database repair is holding: 34 MB, no failed background runs since the clean-up, and every sign-in request in the last 6 hours answered in under half a second with no timeouts.
- Google and Apple both start correctly from nolto.social. Accounts so far: email 23, Google 5, Apple 0.
- Email sign-in shows the same "sign-in failed" message for a wrong password and for a temporary outage, so a short outage looks like a broken login.
- Bluesky sign-in could not start earlier today because Bluesky's server was refused when reading Nolto's public sign-in file. From here the file answers normally, so this needs re-testing from Bluesky's side.
- Google's approval screen still names Lovable, and the default address for sign-in links is still the old lovable.app address.

## Steps

1. Email sign-in: show a clear "temporarily unavailable, try again" message when the service cannot be reached, keep the typed email and password in place, and keep the existing messages for wrong password and unconfirmed email. Add a test for each of the three outcomes.
2. Re-run the Bluesky start check. If it is still refused, record the exact refusal and time so you can match it in your DNS provider's security events; if it passes, close the item.
3. Change the default address for sign-in links to https://nolto.social, if the sign-in settings I can reach allow it; otherwise I give you the one setting to change.
4. Run the full checks (source audit, type check, regression tests, function checks, production build).
5. Publish, so the fixes from today and step 1 reach nolto.social.
6. Verify on the live site, phone and desktop size: the published version is the new one, the Bluesky file carries the logo, the Mastodon and Bluesky return pages offer "Try again" during a simulated outage, and Google, Apple and Mastodon still reach their approval pages.
7. Update the sign-in report and the open-items list with the results.

## Still needs you

- Google's approval screen naming Nolto with the mascot: requires Nolto's own Google registration, entered under Users -> Settings -> Sign in methods -> Google. I cannot create that registration for you. Apple already names Nolto.
- If Bluesky is still refused after step 2: allow `/oauth-client-metadata.json` through bot protection at your DNS provider.
- A real sign-in with your own account through each method after publishing.

## Not included

- Microsoft sign-in stays off (the button appears by itself if you switch it on).
- The profile privacy rule and the dependency audit stay as they are.
- The 7-day measurement is read later; nothing to do today.

## Technical details

- `src/pages/auth/Auth.tsx` `handleSignIn`: branch on `isAuthRetryableFetchError(error)` to a new `auth.signInUnavailable` key in all 8 locale files (key parity test); no automatic resubmission of credentials.
- Tests in `scripts/auth-journey.test.mjs` with the mocked backend; no hosted email-producing calls.
- Bluesky re-check: local PAR reproduction against the deployed `atproto-auth` policy, read-only for Nolto data.
- Auth Site URL via the managed auth configuration; `SITE_URL`, `FEDERATION_DOMAIN` and the redirect allowlist are not changed.
- Published commit today: `184082ae` (9 December); repository head: `ea078ab0`. After publish, compare the live bundle name and `/oauth-client-metadata.json` (`logo_uri`).
- No migrations, no schedule changes.
