'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function AcceptInvite({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setError(null);
    setBusy(true);
    try {
      const { error: err } = await createClient().rpc('accept_invite', { p_token: token });
      if (err) {
        const m = err.message.replace(/^ERROR:\s*/i, '');
        setError(m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.'));
        setBusy(false);
        return;
      }
      window.location.assign('/dashboard');
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" style={{ marginTop: 0 }} disabled={busy} onClick={accept}>{busy ? 'Joining...' : 'Accept and join'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

export function SignOutAndSwitch({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await createClient().auth.signOut();
            window.location.assign(next);
          } catch {
            setError('Could not sign out. Check your connection and try again.');
            setBusy(false);
          }
        }}
      >
        {busy ? 'Signing out...' : 'Sign out and use the invited email'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
