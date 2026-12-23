import { supabase } from "@/lib/supabase";

/** Provision signing material on the server; no private key enters the browser. */
export const createUserActor = async (_userId: string, enableFederation = true): Promise<boolean> => {
  const { data, error } = await supabase.functions.invoke("create-user-actor", { body: { enableFederation } });
  if (error || !data?.success) {
    console.error("Could not enable federation", error || data?.error);
    return false;
  }
  return true;
};

/** Local posting needs an actor record, but must never opt a user into federation. */
export async function getOrCreateLocalActor(userId: string) {
  const load = () => supabase.from("public_actors").select("id, preferred_username")
    .eq("user_id", userId).eq("is_remote", false).maybeSingle();
  const result = await load();
  if (result.error) throw result.error;
  if (result.data) return result.data;
  if (!await createUserActor(userId, false)) throw new Error("Could not prepare your account for posting");
  const created = await load();
  if (created.error) throw created.error;
  if (!created.data) throw new Error("Account actor was not created");
  return created.data;
}
