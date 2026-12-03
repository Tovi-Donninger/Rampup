'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { validateEmail, validatePassword } from '@/lib/validation';
import { safeNext } from '@/lib/site';
import Logo from '@/components/logo';

type Mode = 'signin' | 'signup' | 'forgot';

export default function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const initialMode: Mode = params.get('mode') === 'signup' ? 'signup' : 'signin';
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(
    params.get('error') === 'confirm'
      ? "That link has expired or was already used. If you were confirming your email, it may already be confirmed: try signing in. To reset your password, request a new link."
      : null,
  );
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in (e.g. clicked "Sign in" on the home page): continue to the app.
  useEffect(() => {
    if (params.get('error')) return;
    let cancelled = false;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled && data.session) window.location.replace(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [next, params]);

  function switchTo(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    const em = validateEmail(email);
    if (!em.ok) return setError(em.error);
    if (mode !== 'forgot') {
      const pw = validatePassword(password);
      if (!pw.ok) return setError(pw.error);
    }

    setBusy(true);
    try {
      const supabase = createClient();
      const callback = (to: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(to)}`;
      if (mode === 'forgot') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(em.value, { redirectTo: callback('/reset-password') });
        if (err && /rate|too many/i.test(err.message)) return setError('Too many requests. Please wait a few minutes and try again.');
        if (err) console.error('reset password failed', err.message);
        // Same message whether or not the account exists, so nobody can check who has an account.
        setInfo(`If ${em.value} has a Rampup account, we've sent it a link to choose a new password. Check your inbox and spam folder.`);
      } else if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: em.value,
          password,
          options: { emailRedirectTo: callback(next) },
        });
        if (err) return setError(/rate|too many/i.test(err.message) ? 'Too many requests. Please wait a few minutes and try again.' : err.message);
        if (data.session) window.location.assign(next);
        else setInfo('Check your email to confirm your account. The link brings you straight back here.');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: em.value, password });
        if (err) {
          if (/not confirmed/i.test(err.message)) return setError('Please confirm your email first: open the link we emailed you when you signed up.');
          return setError('Wrong email or password.');
        }
        window.location.assign(next);
      }
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const title = mode === 'signin' ? 'Sign in to Rampup' : mode === 'signup' ? 'Create your account' : 'Reset your password';

  return (
    <main className="auth">
      <div className="logo-wrap"><Logo /></div>
      <h1>{title}</h1>
      <p className="sub">{mode === 'signup' ? 'Free for up to 2 onboardings at a time. No card needed.' : mode === 'forgot' ? "We'll email you a link to choose a new one." : 'Welcome back.'}</p>
      <form className="card" onSubmit={onSubmit} noValidate>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'forgot' && (
          <>
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'signup' && <small style={{ color: 'var(--muted)' }}>At least 8 characters.</small>}
          </>
        )}
        <button type="submit" disabled={busy}>
          {busy ? 'Please wait...' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
        {mode === 'signin' && (
          <button type="button" className="link" onClick={() => switchTo('forgot')}>Forgot your password?</button>
        )}
        <button type="button" className="link" onClick={() => switchTo(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'New here? Create an account' : 'Back to sign in'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="ok" role="status">{info}</p>}
        {mode === 'signup' && (
          <p className="ok" style={{ textAlign: 'center' }}>
            By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>.
          </p>
        )}
      </form>
    </main>
  );
}
