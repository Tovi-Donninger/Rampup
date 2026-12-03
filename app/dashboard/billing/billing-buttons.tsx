'use client';

import { useState } from 'react';
import { openPortal, startCheckout, type RedirectResult } from './actions';

function useRedirect() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go(fn: () => Promise<RedirectResult>) {
    setError(null);
    setBusy(true);
    try {
      const r = await fn();
      if (r.ok) {
        window.location.assign(r.url);
        return; // keep the button busy while the browser leaves
      }
      setError(r.error);
    } catch {
      setError('Could not reach the server. Check your connection and try again.');
    }
    setBusy(false);
  }
  return { busy, error, go };
}

export function ChoosePlan({ planId, label }: { planId: string; label: string }) {
  const r = useRedirect();
  return (
    <>
      <button type="button" className="btn" disabled={r.busy} onClick={() => r.go(() => startCheckout(planId))}>
        {r.busy ? 'Opening checkout...' : label}
      </button>
      {r.error && <p className="error" role="alert">{r.error}</p>}
    </>
  );
}

export function ManageBilling() {
  const r = useRedirect();
  return (
    <>
      <button type="button" className="btn secondary" style={{ marginTop: 12 }} disabled={r.busy} onClick={() => r.go(() => openPortal())}>
        {r.busy ? 'Opening...' : 'Manage billing (change plan, card, invoices, cancel)'}
      </button>
      {r.error && <p className="error" role="alert">{r.error}</p>}
    </>
  );
}
