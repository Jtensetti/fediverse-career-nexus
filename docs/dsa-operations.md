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
| Schedule `nolto-dsa-expiry` | Installed: hourly at :37 (24 runs a day), database only; lifts content holds whose period has ended |
| New pages and staff screens | Published by the owner on 2026-12-23; later changes need a new publish |


## Kill switches

- Stop no-login notices: set `DSA_INTAKE_ENABLED` to anything but `on`. The form answers 503 and the page offers the email draft.
- Stop mail: set `DSA_MAIL_ENABLED` to anything but `on`. Messages stay queued; nothing is claimed or sent. Old closed cases are still erased.
- Stop the schedules: `SELECT cron.unschedule('nolto-dsa-mail');` and `SELECT cron.unschedule('nolto-dsa-expiry');` Recreate them with `scripts/configure-dsa-jobs.sql`. Without `nolto-dsa-expiry`, ended holds stay hidden and wait in the staff queue.
- A dry run is `{"dryRun": true}` to `dsa-worker` with the backend's worker credentials: it returns queue counts and changes nothing.

## Carrying out a decision

| Measure | How it is carried out | Stored as |
| --- | --- | --- |
| Remove a local post, article or comment owned by the affected person | Staff tick the confirmation; the database checks the item, owner, current version and other cases, then hides it in the same step | carried out and checked by Nolto |
| Restore such an item after a review | Same confirmed step. It becomes visible only if no other case hides it; if its owner edited it meanwhile it goes through the ordinary check; if it was deleted nothing is restored. The notice says which | carried out and checked by Nolto |
| Suspend an account, or lift a suspension | Staff use the ban tools, then record it. Refused unless the account is (or is no longer) suspended and the length matches the decision: indefinite means no end date; N days means the longest active suspension ends N days after it was set, give or take a day. Nolto creates or changes no ban | checked against the ban list |
| Anything else (events, jobs, profiles, company posts, remote content, warnings, federation) | Staff do it by hand and tick that Nolto cannot check it | recorded by staff, not verified |

- "Removed" hides the item from everyone but its author; the row is kept so a review can restore it. "Reduced visibility" cannot be chosen for a local post, article or comment, because Nolto can only hide those completely; for other content it is recorded by hand as unverified.
- A hidden item stays hidden when its author edits it, and the ordinary review cannot release it.
- A time-limited hide ends by itself: the hourly routine `dsa_expire_restrictions` lifts it at most an hour after its period is over, never earlier, with the same rules as a confirmed restore (still hidden if another case hides it, not brought back if deleted, through the ordinary check if edited). The trail records it as automatic and the author gets a notice with the real outcome. A review decision that only waited for this is recorded as carried out at the same time. If lifting fails, the item stays hidden, the case shows "Period ended" in the queue, the trail gets one `restriction_expiry_failed` entry a day, and a staff member can lift it with the confirmed action.
- A review decided after a hold has already ended has nothing left to carry out.
- A decision that was never carried out is replaced by the review decision and can no longer be carried out.
- A report that has a case cannot be closed with the old report status buttons; the case decision closes it.

## Rules the database enforces

- Visitors and members cannot read any case table. Each side sees only its own view; the affected person never gets the notice text or the reporter; moderators do not see reporter identity, administrators do.
- A case has at most one decision per step. Step 2 needs an open review request and a reviewer who has not decided the case and is not a party. Step 3 needs an administrator who has not decided it before. If nobody qualifies the review stays open and is shown as blocked; no role is changed.
- Review can be requested for six months after a decision, signed in or through the emailed link (also by a suspended person).
- A decision never carries out a measure; see "Carrying out a decision". A restriction needs a duration (days or indefinite); a notice to the reporter needs at least 20 characters; a review may change the measure, the scope or the duration.
- The trail cannot be edited or deleted. Moderators do not see the reporter's name in it, and only administrators can list member reports.
- Erasure (`dsa_retention`, nightly, also when mail is off): only closed cases, 18 months after the last decision, carrying-out or lifting. A case that is undecided, under review, waiting to be carried out, still hiding content or still owing someone a message (pending, sending or failed; with mail switched off that includes every queued operator alert) is never erased.
- Erased: link, content id, explanation, country, reporter name and email, reporter and affected account, remote account, assignee, the link to the member report, each decision's facts, reasons, reporter note, scope text, basis reference and staff note, review statements, queued messages, lifted restrictions and the content and actor of trail entries.
- Kept: case reference, dates, source, type, category, content kind, language, status, priority; per decision the measure, kind of basis, duration, automation flags, how it was carried out and the deciding staff member; that a review was requested and by which side; kind and time of trail entries. In-app notifications and the original member report are separate records with their own lifetime.
- Links in emails carry a 256-bit key after `#`; only its hash is stored; it expires after 200 days and opens one side of one case.

## Known limits

- Affected accounts on other servers are not notified automatically; the trail records that they could not be reached.
- Email sent to the contact address directly is still handled by hand; open an own-initiative case to track it.
- Authority orders are a register and checklist. Receipt, answer and informing the person are done by the administrator and recorded.
- Account deletion does not yet remove a member's id from open cases.
- A hide of a post is announced to other servers as a deletion by the existing federation rules; other servers decide themselves whether to honour it.
- An undecided case is kept until it is decided; nothing ages it out.
- Request limiting is per network address, per mailbox and overall per day; it is not a bot challenge.

## Tests

- `node scripts/test-support/run-privacy.mjs <pglite>` runs `scripts/test-support/dsa-assertions.sql` in a disposable database.
- `supabase/tests/dsa.test.ts` covers validation, recipients, retries and dry runs with mocked mail.
