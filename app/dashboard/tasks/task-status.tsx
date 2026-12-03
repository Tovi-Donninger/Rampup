'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const STATUSES: [string, string][] = [
  ['not_started', 'Not started'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
  ['blocked', 'Blocked'],
];

export default function TaskStatus({ taskId, status }: { taskId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: string) {
    setError(null);
    setBusy(true);
    try {
      const { data, error: err } = await createClient().from('onboarding_tasks').update({ status: next }).eq('id', taskId).select('id');
      if (err) setError(err.message);
      else if (!data || data.length === 0) setError("Not saved: you don't have permission to change this task.");
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <select aria-label="Status" value={status} disabled={busy} onChange={(e) => change(e.target.value)}>
        {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
