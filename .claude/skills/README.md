# Skills

Copied into the repository at fixed commits, so an upstream change cannot alter them unnoticed.
They are instructions for coding agents. Nothing in the app, the functions or CI runs them.

| Skill | Source and commit | Licence |
| --- | --- | --- |
| `ponytail`, `ponytail-audit`, `ponytail-debt`, `ponytail-review` | DietrichGebert/ponytail @ `c01848810e995f356b91dfcf5d1d24fa8c5dda67` | MIT |
| `supabase`, `supabase-postgres-best-practices` | supabase/agent-skills @ `c9be0e931b7930f7d02126d04774d904c381e7d7` | MIT |
| `vercel-react-best-practices` | vercel-labs/agent-skills @ `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT |
| `differential-review`, `sharp-edges` | trailofbits/skills @ `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` | CC BY-SA 4.0 |

Changed from the originals: the `assets/` and `agents/` folders of the two Trail of Bits skills are left out.

`AGENTS.md` wins where a skill says something else. To update a skill, copy it from a newer commit,
read the difference and change the commit above.
