'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { fmtDay } from '@/lib/format';
import { IconCheck } from '@/components/icons';

export type PortalTask = {
  id: string;
  phase_name: string;
  title: string;
  instructions: string | null;
  task_type: string;
  due_date: string | null;
  required: boolean;
  status: string;
  answer: string | null;
};

const ACTION: Record<string, string> = {
  checkbox: 'Mark as done',
  acknowledge: 'I have read and agree',
  form: 'Send answer',
};

export default function PortalTasks({ token, tasks, today }: { token: string; tasks: PortalTask[]; today: string }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [answers, setAnswers] = useState<Record<string, string>>(() =>
    Object.fromEntries(tasks.map((t) => [t.id, t.answer ?? ''])),
  );

  async function setDone(t: PortalTask, done: boolean) {
    const answer = (answers[t.id] ?? '').trim();
    if (t.task_type === 'form' && done && !answer) {
      return setErrors((e) => ({ ...e, [t.id]: 'Please write your answer first.' }));
    }
    if (answer.length > 5000) return setErrors((e) => ({ ...e, [t.id]: 'Your answer is too long (5000 characters at most).' }));
    setErrors((e) => ({ ...e, [t.id]: '' }));
    setBusyId(t.id);
    try {
      const { error } = await createClient().rpc('portal_set_task', {
        p_token: token,
        p_task_id: t.id,
        p_done: done,
        p_answer: t.task_type === 'form' ? answer : null,
      });
      if (error) setErrors((e) => ({ ...e, [t.id]: error.message }));
      else router.refresh();
    } catch {
      setErrors((e) => ({ ...e, [t.id]: 'Could not reach the server. Check your connection and try again.' }));
    } finally {
      setBusyId(null);
    }
  }

  if (tasks.length === 0) {
    return (
      <div className="card">
        <p style={{ margin: 0 }}>There is nothing for you to do yet. We will be in touch.</p>
      </div>
    );
  }

  const phases: string[] = [];
  tasks.forEach((t) => {
    if (!phases.includes(t.phase_name)) phases.push(t.phase_name);
  });

  return (
    <>
      {phases.map((ph) => (
        <section key={ph} className="phase card">
          <div className="phase-head" style={{ justifyContent: 'space-between' }}>
            <strong>{ph}</strong>
            <span className="muted" style={{ fontSize: '.8rem' }}>
              {tasks.filter((t) => t.phase_name === ph && t.status === 'done').length} of {tasks.filter((t) => t.phase_name === ph).length} done
            </span>
          </div>
          {tasks
            .filter((t) => t.phase_name === ph)
            .map((t) => {
              const isDone = t.status === 'done';
              const overdue = !isDone && t.due_date !== null && t.due_date < today;
              const canAct = t.task_type in ACTION;
              const busy = busyId === t.id;
              return (
                <div key={t.id} className="task portal-task">
                  <div className={`check${isDone ? ' done' : ''}`} aria-hidden="true">{isDone && <IconCheck size={14} />}</div>
                  <div className="body">
                  <div style={{ fontWeight: 600, textDecoration: isDone ? 'line-through' : 'none', color: isDone ? 'var(--muted)' : undefined }}>
                    {t.title}
                    {isDone && <span className="sr-only"> (done)</span>}
                  </div>
                  <div className="meta-line">
                    <span>{t.due_date ? `Due ${fmtDay(t.due_date, today)}` : 'No due date'}</span>
                    {!t.required && <span>Optional</span>}
                    {overdue && <span className="badge red">Overdue</span>}
                  </div>
                  {t.instructions && <p className="task-note" style={{ margin: '6px 0 0' }}>{t.instructions}</p>}

                  {t.task_type === 'form' && (
                    <>
                      <label htmlFor={`a-${t.id}`}>Your answer</label>
                      <textarea
                        id={`a-${t.id}`}
                        rows={4}
                        maxLength={5000}
                        value={answers[t.id] ?? ''}
                        disabled={isDone || busy}
                        onChange={(e) => setAnswers((a) => ({ ...a, [t.id]: e.target.value }))}
                      />
                    </>
                  )}

                  {canAct ? (
                    isDone ? (
                      <button type="button" className="btn secondary" disabled={busy} onClick={() => setDone(t, false)}>
                        {busy ? 'Saving...' : t.task_type === 'form' ? 'Edit answer' : 'Undo'}
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => setDone(t, true)}>
                        {busy ? 'Saving...' : ACTION[t.task_type]}
                      </button>
                    )
                  ) : (
                    <p className="ok">
                      {isDone
                        ? 'Received - thank you.'
                        : t.task_type === 'upload'
                          ? 'File upload is coming soon. For now, please email this to your contact and they will tick it off.'
                          : 'Your contact will complete this step.'}
                    </p>
                  )}
                  {errors[t.id] && <p className="error" role="alert">{errors[t.id]}</p>}
                  </div>
                </div>
              );
            })}
        </section>
      ))}
    </>
  );
}
