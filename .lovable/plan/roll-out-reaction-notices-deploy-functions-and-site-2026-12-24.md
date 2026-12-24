# Roll out reaction notices, deploy functions and site

## What I found

- Both database changes are saved in the project and listed in order, but neither is in the live database yet: the last applied change is the DSA fix (0009). The old reaction trigger is still installed, the new one is missing, and the reaction read rule still knows only the older reply table.
- The project has 71 backend functions.
- `delete-old-branches.sh` is not in the project, not in your Files, and not in this project's chat history. The code storage I can see holds `main`, a publishing branch and three `lovable-backup-main-*` branches.

## Steps

1. Database changes
   - Run the isolated database tests against the committed files first (privacy and DSA assertions), so both changes are rehearsed before they touch production.
   - Apply 0010 (members are told when someone reacts to their post or reply; the unused old trigger is removed) and 0011 (reactions to newer replies can be read, counted and taken back) through the managed migration tool, unchanged and in order.
   - Confirm in the live database: new trigger present, old trigger gone, read rule covers both reply kinds, 12 changes recorded. No test reactions are created in production.

2. Deploy
   - Run the function checks, type checks, tests and production build.
   - Deploy all 71 backend functions, then confirm a few answer as expected without signing in (401 or validation errors only; nothing that sends mail or creates records).
   - Publish the site and confirm nolto.social serves the new revision.

3. Branch clean-up
   - Not run. I cannot find the script, so I cannot judge whether it is safe. Deleting branches in the code repository is also not something I can do from here; on GitHub that is yours to run.
   - If you paste the script, I will read it and tell you exactly which branches it would delete and whether any hold work that is not in `main`.

## Technical details

- 0010 and 0011 are pending journal entries with timestamps newer than the newest applied row, so the migrator runs them as they are. The tool needs one statement of its own to start a run; I will pass a harmless comment on the new trigger function, which becomes entry 0012.
- 0010 drops a function, so an approval prompt may appear.
- 0011 stays within your decision that reactions remain public: it only makes reactions to newer replies readable where the reply itself exists.
- Kill switches, schedules and secrets stay as they are. No mail is sent.
