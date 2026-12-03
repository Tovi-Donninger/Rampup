'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  domainStatusLabel,
  itInstructions,
  normalizeDomain,
  validateLocalPart,
  validateReplyTo,
  validateSenderName,
  type DnsRecord,
} from '@/lib/email-settings';
import { addDomain, checkDomain, removeDomain, saveSender, setFromAddress, type ActionResult } from './actions';

/** Copies text; falls back to the classic copy command where the clipboard API is blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // fall through
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function useAction(onSuccess?: (message: string | null) => void) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function run(fn: () => Promise<ActionResult>) {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const r = await fn();
      if (r.ok) {
        if (onSuccess) onSuccess(r.message ?? null);
        else setMessage(r.message ?? null);
        router.refresh();
      } else setError(r.error);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, message, setError, run };
}

function Feedback({ error, message }: { error: string | null; message: string | null }) {
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p className="ok" role="status">{message}</p>}
    </>
  );
}

export function SenderForm({ companyName, senderName, replyTo }: { companyName: string; senderName: string; replyTo: string }) {
  const [name, setName] = useState(senderName);
  const [reply, setReply] = useState(replyTo);
  const a = useAction();

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const n = validateSenderName(name);
    if (!n.ok) return a.setError(n.error);
    const r = validateReplyTo(reply);
    if (!r.ok) return a.setError(r.error);
    a.run(() => saveSender(n.value, r.value));
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <label htmlFor="sender-name">Sender name</label>
      <input id="sender-name" value={name} maxLength={60} placeholder={companyName} onChange={(e) => setName(e.target.value)} />
      <p className="ok" style={{ marginTop: 4 }}>Leave empty to use your company name. For example: {companyName} People Team.</p>
      <label htmlFor="reply-to">Reply-to email</label>
      <input
        id="reply-to"
        type="email"
        value={reply}
        maxLength={254}
        placeholder="hr@yourcompany.com"
        onChange={(e) => setReply(e.target.value)}
      />
      <p className="ok" style={{ marginTop: 4 }}>When a new person replies to a reminder, the reply goes here. Leave empty for no replies.</p>
      <button type="submit" disabled={a.busy}>{a.busy ? 'Saving...' : 'Save'}</button>
      <Feedback error={a.error} message={a.message} />
    </form>
  );
}

type DomainInfo = { domain: string; status: string; records: DnsRecord[]; localPart: string; checkedAt: string | null };

export function DomainSection({
  companyName,
  configured,
  planAllows,
  domain,
}: {
  companyName: string;
  configured: boolean;
  planAllows: boolean;
  domain: DomainInfo | null;
}) {
  // Adding or removing swaps this section's content, so the confirmation lives here to survive the swap.
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <>
      {notice && <p className="ok" role="status">{notice}</p>}
      {!planAllows && (
        <p className="ok">
          {domain
            ? 'Your current plan does not include your own domain, so emails go out from Rampup for now. '
            : 'Sending from your own domain is included in the Team and Business plans. '}
          <a href="/dashboard/billing">See plans</a>
        </p>
      )}
      {domain ? (
        <DomainDetails companyName={companyName} d={domain} onSwap={setNotice} />
      ) : (
        <AddDomain configured={configured && planAllows} onSwap={setNotice} />
      )}
    </>
  );
}

function AddDomain({ configured, onSwap }: { configured: boolean; onSwap: (m: string | null) => void }) {
  const [value, setValue] = useState('');
  const a = useAction(onSwap);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const d = normalizeDomain(value);
    if (!d.ok) return a.setError(d.error);
    onSwap(null);
    a.run(() => addDomain(d.value));
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <p className="ok">
        Reminders can come from your company&apos;s own address, like onboarding@yourcompany.com. Enter your domain, and we&apos;ll
        give you a few DNS records for your IT person to add (about 5 minutes of work). Until it&apos;s verified, emails keep going
        out from Rampup.
      </p>

      <label htmlFor="domain">Your company domain</label>
      <input id="domain" value={value} placeholder="yourcompany.com" maxLength={253} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" disabled={a.busy || !configured}>{a.busy ? 'Connecting...' : 'Connect domain'}</button>
      <Feedback error={a.error} message={a.message} />
    </form>
  );
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  return (
    <button
      type="button"
      className="btn secondary"
      onClick={async () => setState((await copyText(text)) ? 'done' : 'fail')}
      title={state === 'fail' ? 'Could not copy automatically. Select the text and press Ctrl+C.' : undefined}
    >
      {state === 'done' ? 'Copied' : state === 'fail' ? 'Copy failed' : label}
    </button>
  );
}

function DomainDetails({ companyName, d, onSwap }: { companyName: string; d: DomainInfo; onSwap: (m: string | null) => void }) {
  const status = domainStatusLabel(d.status);
  const color = status.tone === 'ok' ? 'green' : status.tone === 'bad' ? 'var(--danger)' : 'var(--muted)';
  const [local, setLocal] = useState(d.localPart);
  const check = useAction();
  const from = useAction();
  const remove = useAction(onSwap);
  const instructions = itInstructions(d.domain, d.records, companyName);
  const mailto = `mailto:?subject=${encodeURIComponent(`DNS records for ${d.domain} (Rampup emails)`)}&body=${encodeURIComponent(instructions)}`;

  function onSaveFrom(e: React.FormEvent) {
    e.preventDefault();
    const v = validateLocalPart(local);
    if (!v.ok) return from.setError(v.error);
    from.run(() => setFromAddress(v.value));
  }

  function onRemove() {
    if (!window.confirm(`Remove ${d.domain}? Reminders will go out from Rampup's address again.`)) return;
    onSwap(null);
    remove.run(() => removeDomain());
  }

  return (
    <div>
      <p style={{ margin: '8px 0' }}>
        <strong>{d.domain}</strong> &middot; <span style={{ color }}>{status.label}</span>
        {d.checkedAt && <span className="ok"> &middot; last checked {new Date(d.checkedAt).toLocaleString()}</span>}
      </p>

      {d.status === 'verified' ? (
        <p className="ok">Your domain is verified. Reminders to new people come from {d.localPart}@{d.domain}.</p>
      ) : (
        <>
          <p className="ok">
            Ask whoever manages {d.domain} (your IT person or domain provider) to add these records. Then press Check now. We also
            check automatically every day.
          </p>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '.85rem' }}>
              <thead>
                <tr style={{ textAlign: 'left' }}>
                  <th>Type</th>
                  <th>Name / Host</th>
                  <th>Value</th>
                  <th>Priority</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {d.records.map((r, i) => (
                  <tr key={i} style={{ borderTop: '1px solid var(--border)', verticalAlign: 'top' }}>
                    <td style={{ padding: '6px 6px 6px 0' }}>{r.type}</td>
                    <td style={{ padding: 6 }}><code>{r.name}</code></td>
                    <td style={{ padding: 6, wordBreak: 'break-all' }}><code>{r.value}</code></td>
                    <td style={{ padding: 6 }}>{r.priority ?? ''}</td>
                    <td style={{ padding: '6px 0' }}><CopyButton text={r.value} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {d.records.length === 0 && <p className="error">No records were returned yet. Press Check now to load them.</p>}
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <a className="btn secondary" href={mailto} style={{ textDecoration: 'none', borderRadius: 8 }}>Email these to my IT person</a>
            <CopyButton text={instructions} label="Copy all instructions" />
            <button type="button" className="btn" disabled={check.busy} onClick={() => check.run(() => checkDomain())}>
              {check.busy ? 'Checking...' : 'Check now'}
            </button>
          </div>
          <Feedback error={check.error} message={check.message} />
        </>
      )}

      <form onSubmit={onSaveFrom} noValidate style={{ marginTop: 16 }}>
        <label htmlFor="local-part">Send from this address</label>
        <div className="row">
          <input id="local-part" value={local} maxLength={64} onChange={(e) => setLocal(e.target.value)} />
          <span>@{d.domain}</span>
        </div>
        <button type="submit" className="btn" style={{ marginTop: 8 }} disabled={from.busy}>{from.busy ? 'Saving...' : 'Save address'}</button>
        <Feedback error={from.error} message={from.message} />
      </form>

      <button type="button" className="btn danger" style={{ marginTop: 16 }} disabled={remove.busy} onClick={onRemove}>
        {remove.busy ? 'Removing...' : 'Remove domain'}
      </button>
      <Feedback error={remove.error} message={remove.message} />
    </div>
  );
}
