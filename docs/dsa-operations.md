# DSA notice-and-action: how it runs

Built 2026-12-23. Database change `drizzle/migrations/0005_dsa_notice_and_action_workflow.sql`; functions `dsa-notice`, `dsa-case`, `dsa-worker`; screens under `src/components/dsa` and `src/pages/dsa`.

## What is live (since 2026-12-23)

| Part | State |
| --- | --- |
| Case tables, rules, trail, statistics | In the production database (`0005`, fixes in `0006_dsa_rollout_fixes.sql`) |
| Signed-in reports open a case | Active |
| No-login notice (`dsa-notice`) | On: `DSA_INTAKE_ENABLED=on` |
| Mail (`dsa-worker`) | On: `DSA_MAIL_ENABLED=on`, sender `noreply@nolto.social` |
| Schedule `nolto-dsa-mail` | Installed: every 5 minutes (288 checks a day); calls the worker only when a message is due, plus 03:03 UTC for erasure |
| New pages and staff screens | In the code; the owner publishes the frontend |

Until the frontend is published, the public page still shows the email route and staff have no case screen; reports made on the published site already open cases and queue an operator alert.

## Kill switches

- Stop no-login notices: set `DSA_INTAKE_ENABLED` to anything but `on`. The form answers 503 and the page offers the email draft.
- Stop mail: set `DSA_MAIL_ENABLED` to anything but `on`. Messages stay queued; nothing is claimed or sent. Old closed cases are still erased.
- Stop the schedule: `SELECT cron.unschedule('nolto-dsa-mail');` Recreate it with `scripts/configure-dsa-jobs.sql`.
- A dry run is `{"dryRun": true}` to `dsa-worker` with the backend's worker credentials: it returns queue counts and changes nothing.

## Carrying out a decision

| Measure | How it is carried out | Stored as |
| --- | --- | --- |
| Hide or remove a local post, article or comment owned by the affected person | Staff tick the confirmation; the database checks the item, owner, current version and other cases, then hides it in the same step | carried out and checked by Nolto |
| Restore such an item after a review | Same confirmed step. It becomes visible only if no other case hides it; if its owner edited it meanwhile it goes through the ordinary check; if it was deleted nothing is restored. The notice says which | carried out and checked by Nolto |
| Suspend an account, or lift a suspension | Staff use the ban tools, then record it; refused unless the ban list agrees | checked against the ban list |
| Anything else (events, jobs, profiles, company posts, remote content, warnings, federation) | Staff do it by hand and tick that Nolto cannot check it | recorded by staff, not verified |

- "Removed" and "reduced visibility" both hide the item from everyone but its author; the row is kept so a review can restore it.
- A hidden item stays hidden when its author edits it, and the ordinary review cannot release it.
- A time-limited hide does not end by itself: when the period is over the case returns to the queue ("Period ended") and a staff member confirms the lifting. The author is told.
- A decision that was never carried out is replaced by the review decision and can no longer be carried out.
- A report that has a case cannot be closed with the old report status buttons; the case decision closes it.

## Rules the database enforces

- Visitors and members cannot read any case table. Each side sees only its own view; the affected person never gets the notice text or the reporter; moderators do not see reporter identity, administrators do.
- A case has at most one decision per step. Step 2 needs an open review request and a reviewer who has not decided the case and is not a party. Step 3 needs an administrator who has not decided it before. If nobody qualifies the review stays open and is shown as blocked; no role is changed.
- Review can be requested for six months after a decision, signed in or through the emailed link (also by a suspended person).
- A decision never carries out a measure; see "Carrying out a decision". A restriction needs a duration (days or indefinite); a notice to the reporter needs at least 20 characters; a review may change the measure, the scope or the duration.
- The trail cannot be edited or deleted. Moderators do not see the reporter's name in it.
- Erasure (nightly, also when mail is off): only closed cases, 18 months after the last decision, carrying-out or lifting. A case that is undecided, under review, waiting to be carried out, still hiding content or still owing someone a message is never erased.
- Links in emails carry a 256-bit key after `#`; only its hash is stored; it expires after 200 days and opens one side of one case.

## Known limits

- Affected accounts on other servers are not notified automatically; the trail records that they could not be reached.
- Email sent to the contact address directly is still handled by hand; open an own-initiative case to track it.
- Authority orders are a register and checklist. Receipt, answer and informing the person are done by the administrator and recorded.
- Account deletion does not yet remove a member's id from open cases.
- The duration of a suspension is not compared with the decided duration; only that the account is or is not suspended.
- A hide of a post is announced to other servers as a deletion by the existing federation rules; other servers decide themselves whether to honour it.
- An undecided case is kept until it is decided; nothing ages it out.
- Request limiting is per network address, per mailbox and overall per day; it is not a bot challenge.

## Tests

- `node scripts/test-support/run-privacy.mjs <pglite>` runs `scripts/test-support/dsa-assertions.sql` in a disposable database.
- `supabase/tests/dsa.test.ts` covers validation, recipients, retries and dry runs with mocked mail.
