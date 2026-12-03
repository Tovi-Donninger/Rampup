import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SeedButton, NewTemplate } from './actions';

export const dynamic = 'force-dynamic';

type Tpl = { id: string; name: string; type: string; description: string | null };

export default async function TemplatesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mem } = await supabase
    .from('members')
    .select('company_id, role')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!mem) redirect('/dashboard');

  const isAdmin = mem.role === 'admin';
  const { data, error } = await supabase
    .from('templates')
    .select('id, name, type, description')
    .eq('company_id', mem.company_id)
    .is('archived_at', null)
    .order('created_at', { ascending: true });
  const templates = (data ?? []) as Tpl[];

  return (
    <main className="wide">
      <Link href="/dashboard" className="back">&larr; Dashboard</Link>
      <h1>Onboarding templates</h1>
      <p className="sub">A template is a reusable checklist. Start an onboarding from one for each new person.</p>
      {error && <p className="error">Could not load templates. Refresh to try again.</p>}
      {templates.length === 0 && !error && (
        <div className="card">
          <p>You have no templates yet.</p>
          {isAdmin ? <SeedButton companyId={mem.company_id} /> : <p className="ok">Ask an admin to add templates.</p>}
        </div>
      )}
      {templates.length > 0 && (
        <div className="card">
          {templates.map((t) => (
            <Link key={t.id} href={`/dashboard/templates/${t.id}`} className="tpl">
              <strong>{t.name}</strong> <small>{t.type}{t.description ? ` - ${t.description}` : ''}</small>
            </Link>
          ))}
        </div>
      )}
      {isAdmin && <NewTemplate companyId={mem.company_id} />}
    </main>
  );
}
