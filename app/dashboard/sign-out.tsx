'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function SignOut() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className="btn secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await createClient().auth.signOut();
            window.location.assign('/login');
          } catch {
            setError('Could not sign out. Check your connection and try again.');
            setBusy(false);
          }
        }}
      >
        {busy ? 'Signing out...' : 'Sign out'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
