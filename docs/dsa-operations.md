# DSA notice-and-action: how it runs

Built 2026-12-23. Database change `drizzle/migrations/0005_dsa_notice_and_action_workflow.sql`; functions `dsa-notice`, `dsa-case`, `dsa-worker`; screens under `src/components/dsa` and `src/pages/dsa`.

## What is live and what is switched off

| Part | State after this change |
| --- | --- |
| Case tables, rules, trail, statistics | In the production database |
| Signed-in reports open a case | Active in the database (the published site still shows the old report dialog; it works unchanged) |
| No-login notice (`dsa-notice`) | Deployed, answers 503 until the secret `DSA_INTAKE_ENABLED` is `on`; the page then offers the email draft |
| Mail (`dsa-worker`) | Deployed, sends nothing until the secret `DSA_MAIL_ENABLED` is `on`; no schedule exists |
| New pages and staff screens | In the code, not published |

## Turning it on (owner)

1. Review and publish the frontend.
2. Set `DSA_INTAKE_ENABLED=on`.
3. Decide about messages already queued while mail was off (operator alerts and decision notices from signed-in reports). They are sent on the first run.
4. Set `DSA_MAIL_ENABLED=on` and run `scripts/configure-dsa-jobs.sql` once. A dry run is `{"dryRun": true}` to `dsa-worker` with the backend's worker credentials: it returns queue counts only.

## Rules the database enforces

- Visitors and members cannot read any case table. Each side sees only its own view; the affected person never gets the notice text or the reporter; moderators do not see reporter identity, administrators do.
- A case has at most one decision per step. Step 2 needs an open review request and a reviewer who has not decided the case and is not a party. Step 3 needs an administrator who has not decided it before. If nobody qualifies the review stays open and is shown as blocked; no role is changed.
- Review can be requested for six months after a decision, signed in or through the emailed link (also by a suspended person).
- A decision never carries out a measure. Staff apply it with the existing tools and record it; a suspension or its lifting is checked against the ban list, other measures rely on the staff note.
- The trail cannot be edited or deleted. Free text and contact details are erased 18 months after the last decision by the worker's nightly pass.
- Links in emails carry a 256-bit key after `#`; only its hash is stored; it expires after 200 days and opens one side of one case.

## Known limits

- Affected accounts on other servers are not notified automatically; the trail records that they could not be reached.
- Email sent to the contact address directly is still handled by hand; open an own-initiative case to track it.
- Authority orders are a register and checklist. Receipt, answer and informing the person are done by the administrator and recorded.
- Account deletion does not yet remove a member's id from open cases; the 18-month erasure does.
- Request limiting is per network address, per mailbox and overall per day; it is not a bot challenge.

## Tests

- `node scripts/test-support/run-privacy.mjs <pglite>` runs `scripts/test-support/dsa-assertions.sql` in a disposable database.
- `supabase/tests/dsa.test.ts` covers validation, recipients, retries and dry runs with mocked mail.
