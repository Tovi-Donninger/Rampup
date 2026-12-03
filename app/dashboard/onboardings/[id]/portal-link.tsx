'use client';

import { useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

type Status = { expires_at: string; last_used_at: string | null } | null;

function fmt(ts: string) {
  return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export default function PortalLink({ onboardingId, personName }: { onboardingId: string; personName: string }) {
  const [status, setStatus] = useState<Status>(null);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linkInput = useRef<HTMLInputElement>(null);

  async function load() {
    try {
      const { data, error: err } = await createClient().rpc('portal_link_status', { p_onboarding_id: onboardingId });
      if (err) setError(err.message);
      else setStatus((data as Status) ?? null);
    } catch {
      setError('Could not reach the server. Refresh to try again.');
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboardingId]);

  async function create() {
    if (status && !window.confirm('Create a new link? The current link will stop working.')) return;
    setError(null);
    setBusy(true);
    setCopied(false);
    try {
      const { data, error: err } = await createClient().rpc('create_portal_link', { p_onboarding_id: onboardingId });
      if (err) return setError(err.message);
      const res = data as { token: string; expires_at: string };
      setLink(`${window.location.origin}/portal/${res.token}`);
      setStatus({ expires_at: res.expires_at, last_used_at: null });
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    if (!window.confirm(`Turn off the portal link? ${personName} will no longer be able to open it.`)) return;
    setError(null);
    setBusy(true);
    try {
      const { error: err } = await createClient().rpc('revoke_portal_links', { p_onboarding_id: onboardingId });
      if (err) return setError(err.message);
      setLink(null);
      setStatus(null);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    setError(null);
    // Modern clipboard first; some browsers and embedded views block it, so fall back to the classic copy command.
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      return;
    } catch {
      // fall through
    }
    const input = linkInput.current;
    if (input) {
      input.focus();
      input.select();
      try {
        if (document.execCommand('copy')) {
          setCopied(true);
          return;
        }
      } catch {
        // fall through
      }
    }
    setError('Could not copy automatically. The link is selected: press Ctrl+C (or Cmd+C on a Mac) to copy it.');
  }

  return (
    <div className="card" style={{ marginTop: 16 }}>
      <strong>Portal link for {personName.split(' ')[0]}</strong>
      <p className="ok" style={{ marginTop: 4 }}>
        A private page where they see and complete their own tasks, on any phone or computer, without an account.
      </p>
      {link && (
        <>
          <p className="ok">Copy this link now and send it to them. For safety it is shown only once.</p>
          <div className="row">
            <input ref={linkInput} readOnly value={link} aria-label="Portal link" onFocus={(e) => e.target.select()} />
            <button type="button" className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
        </>
      )}
      {status && (
        <p className="ok">
          A link is active until {fmt(status.expires_at)}.
          {status.last_used_at ? ` Last opened ${fmt(status.last_used_at)}.` : ' Not opened yet.'}
        </p>
      )}
      <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
        <button type="button" className="btn" disabled={busy} onClick={create}>
          {status ? 'Create a new link' : 'Create portal link'}
        </button>
        {status && (
          <button type="button" className="btn danger" disabled={busy} onClick={turnOff}>Turn off link</button>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
