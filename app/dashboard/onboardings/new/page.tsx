import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { IconArrowLeft } from '@/components/icons';
import { todayIn } from '@/lib/dates';
import StartForm from './form';

export const dynamic = 'force-dynamic';

export default async function NewOnboardingPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase.from('members').select('id, company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mem || (mem.role !== 'admin' && mem.role !== 'manager')) redirect('/dashboard/onboardings');

  const [tplRes, memRes, coRes] = await Promise.all([
    supabase.from('templates').select('id, name, type').eq('company_id', mem.company_id).is('archived_at', null).order('created_at', { ascending: true }),
    supabase.from('members').select('id, full_name, email, role').eq('company_id', mem.company_id).in('role', ['admin', 'manager']),
    supabase.from('companies').select('timezone').eq('id', mem.company_id).maybeSingle(),
  ]);

  const templates = (tplRes.data ?? []) as { id: string; name: string; type: string }[];
  const managers = ((memRes.data ?? []) as { id: string; full_name: string | null; email: string | null; role: string }[]).map((m) => ({
    id: m.id,
    label: m.full_name || m.email || 'Team member',
  }));

  return (
    <main>
      <Link href="/dashboard/onboardings" className="back"><IconArrowLeft size={14} /> Onboardings</Link>
      <div className="page-head">
        <div>
          <h1>Start an onboarding</h1>
          <p>The template's tasks are copied for this person with real due dates.</p>
        </div>
      </div>
      {templates.length === 0 ? (
        <div className="card">
          <p>You need a template first.</p>
          <Link href="/dashboard/templates">Go to templates</Link>
        </div>
      ) : (
        <StartForm
          templates={templates}
          managers={managers}
          defaultManagerId={mem.id}
          defaultStartDate={todayIn(coRes.data?.timezone)}
        />
      )}
    </main>
  );
}
