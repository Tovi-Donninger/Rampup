'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type Phase = { id: string; name: string; position: number };
export type Task = {
  id: string;
  phase_id: string;
  title: string;
  instructions: string | null;
  task_type: string;
  owner_type: string;
  due_offset_days: number;
  required: boolean;
  position: number;
};
type Template = { id: string; company_id: string; name: string; type: string; description: string | null };

const TYPES: [string, string][] = [
  ['checkbox', 'Checkbox'],
  ['form', 'Form'],
  ['upload', 'Upload file'],
  ['acknowledge', 'Acknowledge'],
  ['approval', 'Approval'],
];
const OWNERS: [string, string][] = [
  ['onboardee', 'The new person'],
  ['manager', 'Their manager'],
];

type Result = { error: { message: string } | null };

export default function TemplateEditor({
  template,
  phases,
  tasks,
  canEdit,
}: {
  template: Template;
  phases: Phase[];
  tasks: Task[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newPhase, setNewPhase] = useState('');

  async function run(fn: (sb: ReturnType<typeof createClient>) => PromiseLike<Result>) {
    setError(null);
    setBusy(true);
    try {
      const { error: err } = await fn(createClient());
      if (err) setError(err.message);
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const nextPhasePos = phases.reduce((m, p) => Math.max(m, p.position), -1) + 1;

  function saveTemplate(patch: { name?: string; description?: string | null }) {
    if (patch.name !== undefined) {
      const n = patch.name.trim();
      if (n.length < 1 || n.length > 120) return setError('Template name must be 1 to 120 characters.');
      patch.name = n;
    }
    run((sb) => sb.from('templates').update(patch).eq('id', template.id));
  }

  function addPhase(e: React.FormEvent) {
    e.preventDefault();
    const n = newPhase.trim();
    if (n.length < 1 || n.length > 120) return setError('Phase name must be 1 to 120 characters.');
    setNewPhase('');
    run((sb) =>
      sb.from('template_phases').insert({ company_id: template.company_id, template_id: template.id, name: n, position: nextPhasePos })
    );
  }

  function renamePhase(p: Phase, value: string) {
    const n = value.trim();
    if (n === p.name) return;
    if (n.length < 1 || n.length > 120) return setError('Phase name must be 1 to 120 characters.');
    run((sb) => sb.from('template_phases').update({ name: n }).eq('id', p.id));
  }

  function deletePhase(p: Phase, count: number) {
    const msg = count > 0 ? `Delete "${p.name}" and its ${count} task(s)?` : `Delete "${p.name}"?`;
    if (!window.confirm(msg)) return;
    run((sb) => sb.from('template_phases').delete().eq('id', p.id));
  }

  function addTask(phase: Phase, title: string) {
    const t = title.trim();
    if (t.length < 1 || t.length > 200) return setError('Task title must be 1 to 200 characters.');
    const pos = tasks.filter((k) => k.phase_id === phase.id).reduce((m, k) => Math.max(m, k.position), -1) + 1;
    run((sb) =>
      sb.from('template_tasks').insert({
        company_id: template.company_id,
        template_id: template.id,
        phase_id: phase.id,
        title: t,
        position: pos,
      })
    );
  }

  function updateTask(task: Task, patch: Record<string, unknown>) {
    run((sb) => sb.from('template_tasks').update(patch).eq('id', task.id));
  }

  function deleteTask(task: Task) {
    if (!window.confirm(`Delete task "${task.title}"?`)) return;
    run((sb) => sb.from('template_tasks').delete().eq('id', task.id));
  }

  return (
    <div>
      {canEdit ? (
        <>
          <input
            aria-label="Template name"
            className="title-input"
            defaultValue={template.name}
            onBlur={(e) => e.target.value.trim() !== template.name && saveTemplate({ name: e.target.value })}
          />
          <textarea
            aria-label="Description"
            rows={2}
            style={{ marginTop: 8 }}
            placeholder="Short description (optional)"
            defaultValue={template.description ?? ''}
            onBlur={(e) =>
              e.target.value.trim() !== (template.description ?? '') && saveTemplate({ description: e.target.value.trim() || null })
            }
          />
        </>
      ) : (
        <>
          <h1>{template.name}</h1>
          {template.description && <p className="sub">{template.description}</p>}
          <p className="ok">Only admins can edit templates.</p>
        </>
      )}
      <p className="alert info" style={{ marginTop: 12 }}>Changes save automatically and never affect onboardings already in progress. Type: {template.type}.</p>
      {error && <p className="error" role="alert">{error}</p>}

      {phases.map((p) => {
        const phaseTasks = tasks.filter((t) => t.phase_id === p.id);
        return (
          <section key={p.id} className="phase card">
            <div className="phase-head">
              {canEdit ? (
                <>
                  <input aria-label="Phase name" defaultValue={p.name} onBlur={(e) => renamePhase(p, e.target.value)} />
                  <button type="button" className="btn danger" disabled={busy} onClick={() => deletePhase(p, phaseTasks.length)}>
                    Delete phase
                  </button>
                </>
              ) : (
                <strong>{p.name}</strong>
              )}
            </div>
            {phaseTasks.length === 0 && <p className="ok">No tasks in this phase yet.</p>}
            {phaseTasks.map((t) => (
              <div key={t.id} className="task">
                {canEdit ? (
                  <>
                    <div className="row">
                      <input
                        aria-label="Task title"
                        defaultValue={t.title}
                        onBlur={(e) => {
                          const v = e.target.value.trim();
                          if (v === t.title) return;
                          if (v.length < 1 || v.length > 200) return setError('Task title must be 1 to 200 characters.');
                          updateTask(t, { title: v });
                        }}
                      />
                      <button type="button" className="btn danger" disabled={busy} onClick={() => deleteTask(t)}>
                        Delete
                      </button>
                    </div>
                    <div className="grid">
                      <div>
                        <label>Type</label>
                        <select value={t.task_type} disabled={busy} onChange={(e) => updateTask(t, { task_type: e.target.value })}>
                          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                      <div>
                        <label>Who does it</label>
                        <select value={t.owner_type} disabled={busy} onChange={(e) => updateTask(t, { owner_type: e.target.value })}>
                          {OWNERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      </div>
                      <div>
                        <label>Due (days from start; negative = before)</label>
                        <input
                          type="number"
                          defaultValue={t.due_offset_days}
                          onBlur={(e) => {
                            const n = Math.trunc(Number(e.target.value));
                            if (!Number.isFinite(n) || n < -365 || n > 365) return setError('Due day must be between -365 and 365.');
                            if (n !== t.due_offset_days) updateTask(t, { due_offset_days: n });
                          }}
                        />
                      </div>
                      <div>
                        <label>Required</label>
                        <select value={t.required ? 'yes' : 'no'} disabled={busy} onChange={(e) => updateTask(t, { required: e.target.value === 'yes' })}>
                          <option value="yes">Required</option>
                          <option value="no">Optional</option>
                        </select>
                      </div>
                    </div>
                    <textarea
                      aria-label="Instructions"
                      rows={2}
                      style={{ marginTop: 8 }}
                      placeholder="Instructions for this task (optional)"
                      defaultValue={t.instructions ?? ''}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== (t.instructions ?? '')) updateTask(t, { instructions: v || null });
                      }}
                    />
                  </>
                ) : (
                  <>
                    <strong>{t.title}</strong>
                    <div className="ok">
                      {TYPES.find(([v]) => v === t.task_type)?.[1]} - {OWNERS.find(([v]) => v === t.owner_type)?.[1]} - day {t.due_offset_days}
                      {t.required ? '' : ' - optional'}
                    </div>
                    {t.instructions && <div className="ok">{t.instructions}</div>}
                  </>
                )}
              </div>
            ))}
            {canEdit && <AddTask disabled={busy} onAdd={(title) => addTask(p, title)} />}
          </section>
        );
      })}

      {canEdit && (
        <form className="card" style={{ marginTop: 20 }} onSubmit={addPhase} noValidate>
          <strong>Add a phase</strong>
          <div className="row" style={{ marginTop: 8 }}>
            <input aria-label="New phase name" placeholder="e.g. First week" value={newPhase} onChange={(e) => setNewPhase(e.target.value)} />
            <button type="submit" className="btn" disabled={busy}>Add phase</button>
          </div>
        </form>
      )}
    </div>
  );
}

function AddTask({ onAdd, disabled }: { onAdd: (title: string) => void; disabled: boolean }) {
  const [title, setTitle] = useState('');
  return (
    <form
      className="row"
      style={{ marginTop: 12 }}
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(title);
        setTitle('');
      }}
    >
      <input aria-label="New task title" placeholder="Add a task..." value={title} onChange={(e) => setTitle(e.target.value)} />
      <button type="submit" className="btn" disabled={disabled}>Add task</button>
    </form>
  );
}
