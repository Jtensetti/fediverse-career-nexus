import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import { wantsSignInPicture } from '@/lib/signInProfile';

const STORAGE = 'nolto_sign_in_picture';

/** Brings the provider's profile picture into a new account, once, in the background. */
export default function SignInProfileImport() {
  const { user } = useAuth();
  const client = useQueryClient();
  useEffect(() => {
    if (!user || !wantsSignInPicture(user) || sessionStorage.getItem(STORAGE) === user.id) return;
    sessionStorage.setItem(STORAGE, user.id);
    let cancelled = false;
    supabase.functions.invoke('import-sign-in-profile', { body: {} }).then(({ data, error }) => {
      // A failed attempt may be repeated on the next visit; the server keeps it to one import.
      if (error) sessionStorage.removeItem(STORAGE);
      else if (data?.imported === true && !cancelled) void client.invalidateQueries();
    });
    return () => { cancelled = true; };
  }, [user, client]);
  return null;
}
