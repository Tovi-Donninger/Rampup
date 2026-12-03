'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { validateEmail, validatePassword } from '@/lib/validation';

export default function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const em = validateEmail(email);
    if (!em.ok) return setError(em.error);
    const pw = validatePassword(password);
    if (!pw.ok) return setError(pw.error);

    setBusy(true);
    try {
      const supabase = createClient();
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: em.value,
          password: pw.value,
          options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (err) return setError(err.message);
        if (data.session) window.location.href = '/dashboard';
        else setInfo('Check your email to confirm your account, then sign in.');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: em.value, password: pw.value });
        if (err) return setError('Wrong email or password.');
        window.location.href = '/dashboard';
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>Rampup</h1>
      <p className="sub">{mode === 'signin' ? 'Sign in to your account' : 'Create your account'}</p>
      <form className="card" onSubmit={onSubmit} noValidate>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
        <button type="submit" disabled={busy}>{busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setInfo(null); }}>
          {mode === 'signin' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="ok">{info}</p>}
      </form>
    </main>
  );
}
