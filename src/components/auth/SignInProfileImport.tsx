import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { createPictureImportTask, wantsSignInPicture } from '@/lib/signInProfile';

const importPicture = createPictureImportTask();

/** Brings the provider's profile picture into a new account, once, in the background. */
export default function SignInProfileImport() {
  const { user } = useAuth();
  const client = useQueryClient();
  const userId = user?.id;
  const shouldImport = wantsSignInPicture(user);
  useEffect(() => {
    if (!userId || !shouldImport) return;
    let cancelled = false;
    void importPicture(userId, async () => {
      const { data, error } = await supabase.functions.invoke('import-sign-in-profile', { body: {} });
      if (error) throw error;
      return data?.imported === true;
    }).then(imported => {
      if (imported && !cancelled) void client.invalidateQueries();
    }).catch(() => { /* A later mount can retry; do not block sign-in. */ });
    return () => { cancelled = true; };
  }, [userId, shouldImport, client]);
  return null;
}
