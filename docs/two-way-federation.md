# Two-way federation

What a member can do with people on Mastodon and other ActivityPub servers, and on Bluesky, and how it works.

| | To other servers | From other servers |
| --- | --- | --- |
| Find | Search for `name@server`, a link, or a Bluesky handle (`lookup-remote-actor`) | WebFinger, also with a subscribe link that opens `/authorize_interaction` |
| Follow, unfollow, block | `send-follow` | `inbox`; a member's block answers follows with Reject |
| Posts, edits, deletions | Queue triggers in the database, sent by `federation` | `inbox` |
| Replies and mentions | The author and everyone named are tagged and get a copy | Shown in the thread, with a notice |
| Likes, reposts, quotes | Like, Announce, Note with `quoteUrl` | Counted, with a notice |
| Polls | Votes are private notes to the author and final; the count comes from the author's server | `record_remote_vote`; nobody, the author included, can see who voted |

Not federated: direct messages, posts from company pages, and anything that is not public.

## Bluesky

Bluesky speaks AT Protocol, not ActivityPub. [Bridgy Fed](https://fed.brid.gy/docs) translates between them. Nolto does not operate it.

- A member turns it on under **Your account on other networks** in the profile settings. Technically the member follows the account `bsky.brid.gy@bsky.brid.gy`; turning it off blocks that account, which makes the bridge delete the copy.
- The member becomes `name.nolto.social.ap.brid.gy` on Bluesky, with `_` replaced by `-`. A profile picture is required, and the username cannot begin or end with `_`.
- Someone on Bluesky can be found from Nolto after following `@ap.brid.gy` there.
- The bridge does not carry over polls, edits, direct messages or posts older than two weeks.

## Data

Remote people exist as rows in `actors` (`is_remote`) with their published profile in `remote_actors_cache`; `remote_accounts()` is the only way the site reads those profiles. A verified account deletion on the other server runs `forget_remote_actor()`, which removes everything about the account except members' own blocks of it.

`scripts/test-support/two-way-federation-assertions.sql` covers the database rules; `supabase/tests/inbox-delivery.test.ts` runs the inbox and the delivery worker with real signatures.
