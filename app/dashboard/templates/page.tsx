import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/supabase/user';
import { SeedButton, NewTemplate } from './actions';
import { IconTemplate } from '@/components/icons';

export const dynamic = 'force-dynamic';

const TYPE_LABEL: Record<string, string> = { employee: 'Employee', contractor: 'Contractor', client: 'Client', vendor: 'Vendor', custom: 'Custom' };

type Tpl = { id: string; name: string; type: string; description: string | null };

export default async function TemplatesPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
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
      <div className="page-head">
        <div>
          <h1>Templates</h1>
          <p>A template is a reusable onboarding plan. Start an onboarding from one for each new person.</p>
        </div>
      </div>
      {error && <p className="error" role="alert">Could not load templates. Refresh to try again.</p>}
      {templates.length === 0 && !error && (
        <div className="list">
          <div className="empty">
            <div className="icon-wrap"><IconTemplate size={22} /></div>
            <h3>No templates yet</h3>
            <p>Start with five ready-made plans for employees, contractors, clients, vendors and remote staff, then adjust them.</p>
            {isAdmin ? <SeedButton companyId={mem.company_id} /> : <p className="ok">Ask an admin to add templates.</p>}
          </div>
        </div>
      )}
      {templates.length > 0 && (
        <div className="tpl-grid">
          {templates.map((t) => (
            <Link key={t.id} href={`/dashboard/templates/${t.id}`} className="tpl-card">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div className="ic"><IconTemplate size={18} /></div>
                <span className="badge teal">{TYPE_LABEL[t.type] ?? t.type}</span>
              </div>
              <div className="title">{t.name}</div>
              {t.description && <div className="meta">{t.description}</div>}
            </Link>
          ))}
        </div>
      )}
      {isAdmin && <NewTemplate companyId={mem.company_id} />}
    </main>
  );
}
