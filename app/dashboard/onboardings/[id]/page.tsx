import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { todayIn } from '@/lib/dates';
import TaskList, { type OnbTask } from './task-list';
import PortalLink from './portal-link';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: onb } = await supabase
    .from('onboardings')
    .select('id, company_id, person_name, person_email, role_title, start_date, status, templates(name)')
    .eq('id', id)
    .maybeSingle();
  if (!onb) notFound();

  const [tasksRes, memRes, coRes] = await Promise.all([
    supabase
      .from('onboarding_tasks')
      .select('id, phase_name, title, instructions, task_type, owner_type, due_date, required, position, status, response')
      .eq('onboarding_id', id)
      .order('position', { ascending: true }),
    supabase.from('members').select('role').eq('company_id', onb.company_id).eq('user_id', user.id).maybeSingle(),
    supabase.from('companies').select('timezone').eq('id', onb.company_id).maybeSingle(),
  ]);

  const tpl = Array.isArray(onb.templates) ? onb.templates[0] : onb.templates;
  const canManage = memRes.data?.role === 'admin' || memRes.data?.role === 'manager';
  const today = todayIn(coRes.data?.timezone);

  return (
    <main className="wide">
      <Link href="/dashboard/onboardings" className="back">&larr; Onboardings</Link>
      <h1>{onb.person_name}</h1>
      <p className="sub">
        {onb.role_title ? `${onb.role_title} - ` : ''}
        {onb.person_email} - {tpl?.name ?? 'Template removed'} - starts {onb.start_date}
      </p>
      <TaskList
        onboardingId={onb.id}
        onboardingStatus={onb.status}
        tasks={(tasksRes.data ?? []) as OnbTask[]}
        canManage={canManage}
        today={today}
      />
      {canManage && onb.status === 'active' && <PortalLink onboardingId={onb.id} personName={onb.person_name} />}
    </main>
  );
}
