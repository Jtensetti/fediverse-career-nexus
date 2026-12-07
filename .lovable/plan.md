# Social sign-in routing for nolto.social (read-only findings)

No settings were changed. This is a lookup, not a build plan.

## What I could read
- nolto.social: connected, primary, proxy mode (Cloudflare DNS), project published.
- Auth redirect allow-list already includes https://nolto.social/**, https://www.nolto.social/** and https://nolto.tensetti.io/**.
- Site URL currently reads https://fediverse-career-newest.lovable.app (not nolto.social) — worth reviewing before cutover.

## What I could not read
The provider-specific "Your own credentials" Redirect/Return URL lists (Apple, Google, Microsoft) are not exposed to my tools. The exact Apple return URL could not be confirmed.

## Documented defaults (unverified for this project)
- Google and Microsoft custom-domain callback: https://nolto.social/~oauth/callback
- Apple: docs do not state the pattern; copy the exact domain and return URL shown in the Apple guided setup. Do not assume the Google pattern.

## Where the owner configures it
- More -> Users -> Auth settings -> Sign In Methods -> Apple / Google / Microsoft -> "Your own credentials".
- Apple .p8 upload happens inside that guided Apple setup (later: "Replace credentials"). Client secret must be renewed every 6 months.
- Register only the URLs listed there at Apple / Google Cloud / Azure, then keep the same URLs checked in Lovable.
