import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { IconArrowLeft } from '@/components/icons';
import TemplateEditor, { type Phase, type Task } from './editor';

export const dynamic = 'force-dynamic';

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { data: tpl } = await supabase
    .from('templates')
    .select('id, company_id, name, type, description')
    .eq('id', id)
    .maybeSingle();
  if (!tpl) notFound();

  const [phasesRes, tasksRes, memRes] = await Promise.all([
    supabase.from('template_phases').select('id, name, position').eq('template_id', id).order('position', { ascending: true }),
    supabase
      .from('template_tasks')
      .select('id, phase_id, title, instructions, task_type, owner_type, due_offset_days, required, position')
      .eq('template_id', id)
      .order('position', { ascending: true }),
    supabase.from('members').select('role').eq('company_id', tpl.company_id).eq('user_id', user.id).maybeSingle(),
  ]);

  return (
    <main className="wide">
      <Link href="/dashboard/templates" className="back"><IconArrowLeft size={14} /> All templates</Link>
      <TemplateEditor
        template={{ id: tpl.id, company_id: tpl.company_id, name: tpl.name, type: tpl.type, description: tpl.description }}
        phases={(phasesRes.data ?? []) as Phase[]}
        tasks={(tasksRes.data ?? []) as Task[]}
        canEdit={memRes.data?.role === 'admin'}
      />
    </main>
  );
}
