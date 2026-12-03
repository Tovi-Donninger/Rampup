import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { todayIn } from '@/lib/dates';
import { fmtDay, initials } from '@/lib/format';
import { buildReport, ownerLabel, type ReportOnboarding } from '@/lib/reports';

export const dynamic = 'force-dynamic';

function Tile({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value${danger ? ' danger' : ''}`}>{value}</div>
    </div>
  );
}

export default async function ReportsPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase.from('members').select('id, company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem) redirect('/dashboard');
  if (mem.role !== 'admin' && mem.role !== 'manager') redirect('/dashboard/tasks');

  const [onbRes, memRes, coRes] = await Promise.all([
    supabase
      .from('onboardings')
      .select(
        'id, person_name, role_title, start_date, status, completed_at, manager_member_id, templates(name), onboarding_tasks(id, title, status, due_date, owner_type, owner_member_id, required)',
      )
      .eq('company_id', mem.company_id),
    supabase.from('members').select('id, full_name, email').eq('company_id', mem.company_id),
    supabase.from('companies').select('timezone').eq('id', mem.company_id).maybeSingle(),
  ]);

  const today = todayIn(coRes.data?.timezone);
  const { rows, summary } = buildReport((onbRes.data ?? []) as unknown as ReportOnboarding[], today);
  const names: Record<string, string> = Object.fromEntries(
    ((memRes.data ?? []) as { id: string; full_name: string | null; email: string }[]).map((m) => [m.id, m.full_name || m.email]),
  );
  const overdueRows = rows.filter((r) => r.overdue.length > 0);

  return (
    <main className="wide">
      <div className="page-head">
        <div>
          <h1>Reports</h1>
          <p>How every active onboarding is going, as of today ({fmtDay(today, today)}).</p>
        </div>
      </div>
      {onbRes.error && <p className="error" role="alert">Could not load the report. Refresh to try again.</p>}

      <div className="stats">
        <Tile label="Active onboardings" value={summary.active} />
        <Tile label="Average progress" value={`${summary.avgProgress}%`} />
        <Tile label="Overdue tasks" value={summary.overdueTasks} danger={summary.overdueTasks > 0} />
        <Tile label="Starting in next 14 days" value={summary.startingNext14} />
        <Tile label="Completed in last 30 days" value={summary.completedLast30} />
      </div>

      <div className="section-title"><h2>Progress by person</h2></div>
      <div className="list">
        {rows.length === 0 && <div className="empty" style={{ padding: 28 }}><p style={{ margin: 0 }}>No active onboardings right now.</p></div>}
        {rows.map((r) => (
          <Link key={r.id} href={`/dashboard/onboardings/${r.id}`} className="list-row" style={{ alignItems: 'flex-start' }}>
            <div className="avatar">{initials(r.person_name)}</div>
            <div className="main">
              <div className="title">{r.person_name}</div>
              <div className="meta">
                {r.role_title ? `${r.role_title} · ` : ''}
                {r.template} · starts {fmtDay(r.start_date, today)}
                {r.manager_member_id ? ` · manager: ${names[r.manager_member_id] ?? 'unknown'}` : ' · no manager set'}
              </div>
              <div className="meta">
                {r.next ? `Next: ${r.next.title}${r.next.due_date ? ` (due ${fmtDay(r.next.due_date, today)})` : ''}` : 'All tasks done'}
              </div>
            </div>
            <div className="side">
              <div className="meta" style={{ marginBottom: 6 }}>
                {r.done} of {r.total} · {r.pct}%
                {r.overdue.length > 0 && <span className="badge red" style={{ marginLeft: 8 }}>{r.overdue.length} overdue</span>}
              </div>
              <div className="progress sm"><span style={{ width: `${r.pct}%` }} /></div>
            </div>
          </Link>
        ))}
      </div>

      <div className="section-title"><h2>Overdue tasks</h2></div>
      <div className="list">
        {overdueRows.length === 0 && <div className="empty" style={{ padding: 28 }}><p style={{ margin: 0 }}>Nothing is overdue.</p></div>}
        {overdueRows.flatMap((r) =>
          r.overdue.map((t) => (
            <div key={t.id} className="list-row">
              <div className="main">
                <div className="title">{t.title}</div>
                <div className="meta-line">
                  <Link href={`/dashboard/onboardings/${r.id}`}>{r.person_name}</Link>
                  <span>Waiting on {ownerLabel(t, r, names)}</span>
                </div>
              </div>
              <span className="badge red">Due {fmtDay(t.due_date, today)}</span>
            </div>
          )),
        )}
      </div>
    </main>
  );
}
