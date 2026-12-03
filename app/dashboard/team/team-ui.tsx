'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { initials } from '@/lib/format';
import { INVITE_ROLES, roleLabel } from '@/lib/invites';
import { validateEmail } from '@/lib/validation';
import { changeRole, inviteMember, removeMember, revokeInvite } from './actions';

export function InviteForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ link: string; emailed: boolean; email: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    setCopied(false);
    const em = validateEmail(email);
    if (!em.ok) return setError(em.error);
    setBusy(true);
    try {
      const r = await inviteMember(em.value, role);
      if (!r.ok) return setError(r.error);
      setDone(r);
      setEmail('');
      router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError('Could not copy automatically. Select the link and copy it yourself.');
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="inv-email">Their work email</label>
      <input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
      <label htmlFor="inv-role">Role</label>
      <select id="inv-role" value={role} onChange={(e) => setRole(e.target.value)}>
        {INVITE_ROLES.map((r) => (
          <option key={r.id} value={r.id}>{r.label}: {r.help}</option>
        ))}
      </select>
      <button type="submit" disabled={busy}>{busy ? 'Sending...' : 'Send invite'}</button>
      {error && <p className="error" role="alert">{error}</p>}
      {done && (
        <div className="ok" role="status">
          <p style={{ margin: '0 0 6px' }}>
            {done.emailed
              ? `Invite sent to ${done.email}. You can also share this link with them yourself:`
              : `Invite created, but the email could not be sent right now. Send ${done.email} this link yourself:`}
          </p>
          <div className="row">
            <input readOnly value={done.link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
            <button type="button" className="btn secondary" onClick={() => copy(done.link)}>{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <p style={{ margin: '6px 0 0' }}>The link works for 14 days and only for {done.email}.</p>
        </div>
      )}
    </form>
  );
}

export function MemberRow(props: { id: string; email: string; name: string | null; role: string; isMe: boolean; canEdit: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setError(null);
    setBusy(true);
    try {
      const r = await fn();
      if (!r.ok) setError(r.error ?? 'Something went wrong. Please try again.');
      else router.refresh();
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="task">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row" style={{ minWidth: 0 }}>
          <div className="avatar">{initials(props.name || props.email)}</div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>
              {props.name || props.email}
              {props.isMe && <span className="badge" style={{ marginLeft: 8 }}>You</span>}
            </div>
            {props.name && <small style={{ color: 'var(--muted)' }}>{props.email}</small>}
          </div>
        </div>
        {props.canEdit ? (
          <div className="row">
            <select
              aria-label={`Role for ${props.email}`}
              value={props.role}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value;
                if (props.isMe && next !== 'admin' && !window.confirm('Remove your own admin rights? You will no longer be able to manage the team, templates or billing.')) return;
                run(() => changeRole(props.id, next));
              }}
              style={{ width: 'auto' }}
            >
              {INVITE_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() => {
                const msg = props.isMe
                  ? 'Leave this company? You will lose access to it.'
                  : `Remove ${props.email} from your team? Tasks assigned to them will become unassigned.`;
                if (window.confirm(msg)) run(() => removeMember(props.id));
              }}
            >
              {props.isMe ? 'Leave' : 'Remove'}
            </button>
          </div>
        ) : (
          <span className={`badge ${props.role === 'admin' ? 'teal' : props.role === 'manager' ? 'blue' : ''}`}>{roleLabel(props.role)}</span>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

export function InviteRow(props: { id: string; email: string; role: string; expired: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="task">
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <div className="row" style={{ minWidth: 0 }}>
          <div className="avatar" style={{ background: 'var(--bg-sunk)', color: 'var(--muted)' }}>{initials(props.email)}</div>
          <div>
            <div style={{ fontWeight: 600 }}>{props.email}</div>
            <small style={{ color: 'var(--muted)' }}>
              {props.role} · {props.expired ? <span style={{ color: 'var(--danger)' }}>expired: invite again to send a new link</span> : 'invite sent'}
            </small>
          </div>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={busy}
          onClick={async () => {
            setError(null);
            setBusy(true);
            try {
              const r = await revokeInvite(props.id);
              if (!r.ok) setError(r.error);
              else router.refresh();
            } catch {
              setError('Could not reach the server. Check your connection and try again.');
            } finally {
              setBusy(false);
            }
          }}
        >
          Cancel invite
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
