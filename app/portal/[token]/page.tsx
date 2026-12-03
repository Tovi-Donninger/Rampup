import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates';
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
      <main>
        <h1>Link not available</h1>
        <div className="card">
          <p>{message}</p>
        </div>
      </main>
    );
  }

  const done = data.tasks.filter((t) => t.status === 'done').length;
  const pct = data.tasks.length ? Math.round((done / data.tasks.length) * 100) : 0;

  return (
    <main>
      <p className="ok" style={{ marginTop: 0 }}>{data.company_name}</p>
      <h1>Welcome, {data.person_name.split(' ')[0]}</h1>
      <p className="sub">
        {data.role_title ? `${data.role_title} - ` : ''}starting {data.start_date}. Here is what we need from you.
      </p>
      <div className="card">
        <strong>{done} of {data.tasks.length} done ({pct}%)</strong>
        <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, marginTop: 8 }}>
          <div style={{ width: `${pct}%`, height: 8, background: 'var(--accent)', borderRadius: 4 }} />
        </div>
      </div>
      <PortalTasks token={token} tasks={data.tasks} today={todayIn(data.company_timezone)} />
      <p className="ok" style={{ textAlign: 'center', marginTop: 32 }}>Keep this link private: anyone who has it can see this page.</p>
    </main>
  );
}
