'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { validatePassword } from '@/lib/validation';
import Logo from '@/components/logo';

export default function ResetPasswordPage() {
  const [ready, setReady] = useState<'checking' | 'yes' | 'no'>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data }) => setReady(data.user ? 'yes' : 'no'))
      .catch(() => setReady('no'));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const pw = validatePassword(password);
    if (!pw.ok) return setError(pw.error);
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      const { error: err } = await createClient().auth.updateUser({ password });
      if (err) {
        if (/different from the old/i.test(err.message)) return setError('Choose a password different from your old one.');
        if (/weak|pwned|leaked/i.test(err.message)) return setError('That password is too easy to guess. Choose a stronger one.');
        return setError('Could not save your new password. Please request a new reset link.');
      }
      setDone(true);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <div className="logo-wrap"><Logo /></div>
      <h1>Choose a new password</h1>
      {ready === 'checking' && <p className="sub">One moment...</p>}
      {ready === 'no' && (
        <>
          <p className="sub">This reset link has expired or was already used.</p>
          <p style={{ textAlign: 'center' }}><Link href="/login" className="btn">Request a new link</Link></p>
        </>
      )}
      {ready === 'yes' && !done && (
        <form className="card" onSubmit={onSubmit} noValidate>
          <label htmlFor="pw">New password</label>
          <input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <small style={{ color: 'var(--muted)' }}>At least 8 characters.</small>
          <label htmlFor="pw2">Type it again</label>
          <input id="pw2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Save new password'}</button>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      )}
      {done && (
        <div className="card">
          <p style={{ marginTop: 0 }}>Your password has been changed.</p>
          <Link href="/dashboard" className="btn block">Go to your dashboard</Link>
        </div>
      )}
    </main>
  );
}
