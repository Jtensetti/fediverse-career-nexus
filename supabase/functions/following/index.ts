import { buildFollowingUrl } from "../_shared/federation-urls.ts";
import { followCollection } from "../_shared/follow-collection.ts";
Deno.serve(followCollection("following", "outgoing_follows", "remote_actor_url", buildFollowingUrl));
