'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { fmtDay, onboardingBadge, taskBadge } from '@/lib/format';

export type OnbTask = {
  id: string;
  phase_name: string;
  title: string;
  instructions: string | null;
  task_type: string;
  owner_type: string;
  due_date: string | null;
  required: boolean;
  position: number;
  status: string;
  response: { answer?: string } | null;
};

const STATUSES: [string, string][] = [
  ['not_started', 'Not started'],
  ['in_progress', 'In progress'],
  ['done', 'Done'],
  ['blocked', 'Blocked'],
];
const TYPE_LABEL: Record<string, string> = {
  checkbox: 'Checkbox',
  form: 'Form',
  upload: 'Upload file',
  acknowledge: 'Acknowledge',
  approval: 'Approval',
};
const OWNER_LABEL: Record<string, string> = { onboardee: 'The new person', manager: 'Manager', specific_member: 'Assigned person' };

export default function TaskList({
  onboardingId,
  onboardingStatus,
  tasks,
  canManage,
  today,
  side,
}: {
  onboardingId: string;
  onboardingStatus: string;
  tasks: OnbTask[];
  canManage: boolean;
  today: string;
  side?: React.ReactNode;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(
    fn: (sb: ReturnType<typeof createClient>) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  ) {
    setError(null);
    setBusy(true);
    try {
      const { data, error: err } = await fn(createClient());
      if (err) setError(err.message);
      // Row-level security silently skips rows you may not change, so 0 rows updated means it did not save.
      else if (!data || data.length === 0) setError("This change wasn't saved: you don't have permission to change it. Refresh and try again.");
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  // Tasks of a cancelled or completed onboarding are read-only and never "overdue".
  const isActive = onboardingStatus === 'active';
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const phases: string[] = [];
  tasks.forEach((t) => {
    if (!phases.includes(t.phase_name)) phases.push(t.phase_name);
  });

  function setStatus(t: OnbTask, status: string) {
    run((sb) => sb.from('onboarding_tasks').update({ status }).eq('id', t.id).select('id'));
  }

  function setOnboardingStatus(status: string) {
    if (status === 'cancelled' && !window.confirm('Cancel this onboarding? Their portal link will stop working.')) return;
    if (status === 'completed') {
      const openRequired = tasks.filter((t) => t.required && t.status !== 'done').length;
      const msg = openRequired
        ? `${openRequired} required task${openRequired === 1 ? ' is' : 's are'} not done yet. Mark this onboarding complete anyway? Their portal link will stop working.`
        : 'Mark this onboarding complete? Their portal link will stop working.';
      if (!window.confirm(msg)) return;
    }
    run((sb) => sb.from('onboardings').update({ status }).eq('id', onboardingId).select('id'));
  }


  const badge = onboardingBadge(onboardingStatus);

  return (
    <div className="detail-grid">
      <div className="detail-main">
        {error && <p className="error" role="alert">{error}</p>}
        {phases.length === 0 && (
          <div className="list"><div className="empty"><p style={{ margin: 0 }}>This onboarding has no tasks.</p></div></div>
        )}
        {phases.map((ph, i) => {
          const list = tasks.filter((t) => t.phase_name === ph);
          const phDone = list.filter((t) => t.status === 'done').length;
          return (
            <section key={ph} className="phase card" style={i === 0 ? { marginTop: 0 } : undefined}>
              <div className="phase-head" style={{ justifyContent: 'space-between' }}>
                <strong>{ph}</strong>
                <span className="muted" style={{ fontSize: '.8rem' }}>{phDone} of {list.length} done</span>
              </div>
              {list.map((t) => {
                const overdue = isActive && t.status !== 'done' && t.due_date !== null && t.due_date < today;
                const tb = taskBadge(t.status);
                return (
                  <div key={t.id} className="task">
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--muted)' : undefined }}>
                          {t.title}
                        </div>
                        <div className="meta-line">
                          <span>{TYPE_LABEL[t.task_type] ?? t.task_type}</span>
                          <span>{OWNER_LABEL[t.owner_type] ?? t.owner_type}</span>
                          {t.due_date && <span>Due {fmtDay(t.due_date, today)}</span>}
                          {!t.required && <span>Optional</span>}
                          {overdue && <span className="badge red">Overdue</span>}
                        </div>
                        {t.instructions && <div className="task-note">{t.instructions}</div>}
                        {t.response?.answer && (
                          <div className="answer">
                            <div className="muted" style={{ fontSize: '.75rem', fontWeight: 600 }}>THEIR ANSWER</div>
                            {t.response.answer}
                          </div>
                        )}
                      </div>
                      <div style={{ width: 140, flexShrink: 0, textAlign: 'right' }}>
                        {canManage && isActive ? (
                          <select aria-label={`Status of ${t.title}`} value={t.status} disabled={busy} onChange={(e) => setStatus(t, e.target.value)}>
                            {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                          </select>
                        ) : (
                          <span className={`badge ${tb.cls}`}>{tb.label}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      <aside className="detail-side">
        <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted" style={{ fontSize: '.85rem', fontWeight: 600 }}>Progress</span>
            <span className={`badge ${badge.cls}`}>{badge.label}</span>
          </div>
          <div style={{ fontSize: '2rem', fontWeight: 750, letterSpacing: '-0.02em', margin: '6px 0 8px' }}>{pct}%</div>
          <div className="progress"><span style={{ width: `${pct}%` }} /></div>
          <p className="ok" style={{ marginTop: 8 }}>{done} of {tasks.length} tasks done</p>
          {!isActive && (
            <p className="ok">This onboarding is {badge.label.toLowerCase()}, so its tasks can&apos;t be changed.{canManage ? ' Reopen it to continue.' : ''}</p>
          )}
          {canManage && isActive && (
            <div className="row" style={{ flexWrap: 'wrap', marginTop: 14 }}>
              <button type="button" className="btn" disabled={busy} onClick={() => setOnboardingStatus('completed')}>Mark complete</button>
              <button type="button" className="btn danger" disabled={busy} onClick={() => setOnboardingStatus('cancelled')}>Cancel</button>
            </div>
          )}
          {canManage && !isActive && (
            <button type="button" className="btn secondary" style={{ marginTop: 14 }} disabled={busy} onClick={() => setOnboardingStatus('active')}>Reopen</button>
          )}
        </div>
        {side}
      </aside>
    </div>
  );
}
