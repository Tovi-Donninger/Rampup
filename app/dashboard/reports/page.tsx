import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates';
import { buildReport, ownerLabel, type ReportOnboarding } from '@/lib/reports';

export const dynamic = 'force-dynamic';

function Tile({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div className="ok" style={{ marginTop: 0 }}>{label}</div>
      <div style={{ fontSize: '1.6rem', fontWeight: 600, color: danger ? 'var(--danger)' : undefined }}>{value}</div>
    </div>
  );
}

export default async function ReportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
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
      <Link href="/dashboard" className="back">&larr; Dashboard</Link>
      <h1>Reports</h1>
      <p className="sub">How every active onboarding is going, as of today ({today}).</p>
      {onbRes.error && <p className="error">Could not load the report. Refresh to try again.</p>}

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
        <Tile label="Active onboardings" value={summary.active} />
        <Tile label="Average progress" value={`${summary.avgProgress}%`} />
        <Tile label="Overdue tasks" value={summary.overdueTasks} danger={summary.overdueTasks > 0} />
        <Tile label="Starting in next 14 days" value={summary.startingNext14} />
        <Tile label="Completed in last 30 days" value={summary.completedLast30} />
      </div>

      <section className="phase card">
        <strong>Progress by person</strong>
        {rows.length === 0 && <p className="ok">No active onboardings right now.</p>}
        {rows.map((r) => (
          <div key={r.id} className="task">
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <div style={{ flex: 1 }}>
                <Link href={`/dashboard/onboardings/${r.id}`}><strong>{r.person_name}</strong></Link>
                <div className="ok" style={{ marginTop: 2 }}>
                  {r.role_title ? `${r.role_title} - ` : ''}
                  {r.template} - starts {r.start_date}
                  {r.manager_member_id ? ` - manager: ${names[r.manager_member_id] ?? 'unknown'}` : ' - no manager set'}
                </div>
                <div className="ok" style={{ marginTop: 2 }}>
                  {r.next ? `Next: ${r.next.title}${r.next.due_date ? ` (due ${r.next.due_date})` : ''}` : 'All tasks done'}
                </div>
              </div>
              <div style={{ width: 170, textAlign: 'right' }}>
                <div>{r.done} of {r.total} ({r.pct}%)</div>
                <div style={{ height: 6, background: 'var(--border)', borderRadius: 3, marginTop: 4 }}>
                  <div style={{ width: `${r.pct}%`, height: 6, background: 'var(--accent)', borderRadius: 3 }} />
                </div>
                {r.overdue.length > 0 && <div style={{ color: 'var(--danger)', fontSize: '.875rem', marginTop: 4 }}>{r.overdue.length} overdue</div>}
              </div>
            </div>
          </div>
        ))}
      </section>

      <section className="phase card">
        <strong>Overdue tasks</strong>
        {overdueRows.length === 0 && <p className="ok">Nothing is overdue.</p>}
        {overdueRows.flatMap((r) =>
          r.overdue.map((t) => (
            <div key={t.id} className="task">
              <strong>{t.title}</strong>
              <div className="ok" style={{ marginTop: 2 }}>
                <Link href={`/dashboard/onboardings/${r.id}`}>{r.person_name}</Link> - was due {t.due_date} - waiting on{' '}
                {ownerLabel(t, r, names)}
              </div>
            </div>
          )),
        )}
      </section>
    </main>
  );
}
