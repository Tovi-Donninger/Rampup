import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates';
import { isMyTask, groupByDue, type MyTask } from '@/lib/my-tasks';
import TaskStatus from './task-status';

export const dynamic = 'force-dynamic';

const TYPE_LABEL: Record<string, string> = {
  checkbox: 'Checkbox',
  form: 'Form',
  upload: 'Upload file',
  acknowledge: 'Acknowledge',
  approval: 'Approval',
};

export default async function MyTasksPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase.from('members').select('id, company_id').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem) redirect('/dashboard');

  const [tasksRes, coRes] = await Promise.all([
    supabase
      .from('onboarding_tasks')
      .select('id, title, task_type, owner_type, owner_member_id, due_date, status, onboardings!inner(id, person_name, status, manager_member_id)')
      .eq('company_id', mem.company_id)
      .neq('status', 'done')
      .eq('onboardings.status', 'active')
      .order('due_date', { ascending: true, nullsFirst: false }),
    supabase.from('companies').select('timezone').eq('id', mem.company_id).maybeSingle(),
  ]);

  const today = todayIn(coRes.data?.timezone);
  const mine = ((tasksRes.data ?? []) as unknown as MyTask[]).filter((t) => isMyTask(t, mem.id));
  const groups = groupByDue(mine, today);

  return (
    <main className="wide">
      <Link href="/dashboard" className="back">&larr; Dashboard</Link>
      <h1>My tasks</h1>
      <p className="sub">Open tasks you are responsible for, across all active onboardings.</p>
      {tasksRes.error && <p className="error">Could not load your tasks. Refresh to try again.</p>}
      {!tasksRes.error && mine.length === 0 && (
        <div className="card">
          <p>Nothing to do right now. Tasks assigned to you, or to the manager of someone you onboard, show up here.</p>
        </div>
      )}
      {groups.map((g) =>
        g.tasks.length === 0 ? null : (
          <section key={g.key} className="phase card">
            <strong style={{ color: g.key === 'overdue' ? 'var(--danger)' : undefined }}>
              {g.label} ({g.tasks.length})
            </strong>
            {g.tasks.map((t) => {
              const onb = Array.isArray(t.onboardings) ? t.onboardings[0] : t.onboardings;
              return (
                <div key={t.id} className="task">
                  <div className="row">
                    <div style={{ flex: 1 }}>
                      <strong>{t.title}</strong>
                      <div className="ok" style={{ marginTop: 2 }}>
                        <Link href={`/dashboard/onboardings/${onb.id}`}>{onb.person_name}</Link>
                        {' - '}
                        {TYPE_LABEL[t.task_type] ?? t.task_type}
                        {t.due_date ? ` - due ${t.due_date}` : ''}
                      </div>
                    </div>
                    <div style={{ width: 150 }}>
                      <TaskStatus taskId={t.id} status={t.status} />
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        ),
      )}
    </main>
  );
}
