import { buildFollowersUrl } from "../_shared/federation-urls.ts";
import { followCollection } from "../_shared/follow-collection.ts";
Deno.serve(followCollection("followers", "actor_followers", "follower_actor_url", buildFollowersUrl));
