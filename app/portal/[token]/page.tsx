import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates';
import { fmtDay } from '@/lib/format';
import PortalTasks, { type PortalTask } from './portal-tasks';

export const dynamic = 'force-dynamic';

// The link itself is the key, so never leak it to other sites or search engines.
export const metadata: Metadata = {
  title: 'Your onboarding',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

type PortalData = {
  person_name: string;
  role_title: string | null;
  start_date: string;
  company_name: string;
  company_timezone: string | null;
  tasks: PortalTask[];
};

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  let data: PortalData | null = null;
  let message = 'This link is not valid. Ask your contact for a new one.';

  try {
    const res = await (await createClient()).rpc('portal_get', { p_token: token });
    if (res.error) message = res.error.message;
    else data = res.data as PortalData;
  } catch {
    message = 'Could not reach the server. Refresh the page to try again.';
  }

  if (!data) {
    return (
      <main className="auth">
        <h1>Link not available</h1>
        <div className="card">
          <p style={{ margin: 0 }}>{message}</p>
        </div>
      </main>
    );
  }

  const done = data.tasks.filter((t) => t.status === 'done').length;
  const pct = data.tasks.length ? Math.round((done / data.tasks.length) * 100) : 0;

  const first = data.person_name.split(' ')[0];
  const remaining = data.tasks.length - done;

  return (
    <main className="portal">
      <header className="portal-hero">
        <div className="company">{data.company_name}</div>
        <h1>Welcome, {first}!</h1>
        <p>
          {data.role_title ? `${data.role_title} · ` : ''}starting {fmtDay(data.start_date)}.{' '}
          {data.tasks.length === 0 ? '' : remaining === 0 ? "You're all done. Thank you!" : 'Here is what we need from you.'}
        </p>
        {data.tasks.length > 0 && (
          <>
            <div className="progress"><span style={{ width: `${pct}%` }} /></div>
            <div className="count">{done} of {data.tasks.length} done · {pct}%</div>
          </>
        )}
      </header>
      <PortalTasks token={token} tasks={data.tasks} today={todayIn(data.company_timezone)} />
      <p className="ok" style={{ textAlign: 'center', marginTop: 32 }}>
        Keep this link private: anyone who has it can see this page. Powered by Rampup.
      </p>
    </main>
  );
}
