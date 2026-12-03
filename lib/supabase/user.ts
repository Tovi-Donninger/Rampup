import { cache } from 'react';
import { createClient } from './server';

/** The signed-in user, checked once per request and shared by layouts and pages. */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});
