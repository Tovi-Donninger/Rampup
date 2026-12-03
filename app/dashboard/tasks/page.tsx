import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { todayIn } from '@/lib/dates';
import { isMyTask, groupByDue, type MyTask } from '@/lib/my-tasks';
import TaskStatus from './task-status';
import { fmtDay } from '@/lib/format';
import { IconCheck } from '@/components/icons';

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
  const user = await getCurrentUser();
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
      <div className="page-head">
        <div>
          <h1>My tasks</h1>
          <p>Open tasks you are responsible for, across all active onboardings.</p>
        </div>
      </div>
      {tasksRes.error && <p className="error" role="alert">Could not load your tasks. Refresh to try again.</p>}
      {!tasksRes.error && mine.length === 0 && (
        <div className="list">
          <div className="empty">
            <div className="icon-wrap"><IconCheck size={22} /></div>
            <h3>You&apos;re all caught up</h3>
            <p>Tasks assigned to you, or to the manager of someone you onboard, show up here.</p>
          </div>
        </div>
      )}
      {groups.map((g) =>
        g.tasks.length === 0 ? null : (
          <section key={g.key}>
            <div className="section-title" style={{ marginTop: 20 }}>
              <h2 style={{ color: g.key === 'overdue' ? 'var(--danger)' : undefined }}>
                {g.label} <span className={`badge ${g.key === 'overdue' ? 'red' : g.key === 'today' ? 'amber' : ''}`}>{g.tasks.length}</span>
              </h2>
            </div>
            <div className="list">
              {g.tasks.map((t) => {
                const onb = Array.isArray(t.onboardings) ? t.onboardings[0] : t.onboardings;
                return (
                  <div key={t.id} className="list-row">
                    <div className="main">
                      <div className="title">{t.title}</div>
                      <div className="meta-line">
                        <Link href={`/dashboard/onboardings/${onb.id}`}>{onb.person_name}</Link>
                        <span>{TYPE_LABEL[t.task_type] ?? t.task_type}</span>
                        {t.due_date && <span>Due {fmtDay(t.due_date, today)}</span>}
                      </div>
                    </div>
                    <div style={{ width: 150, flexShrink: 0 }}>
                      <TaskStatus taskId={t.id} status={t.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ),
      )}
    </main>
  );
}
