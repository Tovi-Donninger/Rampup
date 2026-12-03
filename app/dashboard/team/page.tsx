import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { roleLabel } from '@/lib/invites';
import { InviteForm, MemberRow, InviteRow } from './team-ui';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: mine } = await supabase.from('members').select('id, company_id, role').eq('user_id', user.id).limit(1).maybeSingle();
  if (!mine) redirect('/dashboard');
  const isAdmin = mine.role === 'admin';

  const [membersRes, invitesRes] = await Promise.all([
    supabase.from('members').select('id, email, full_name, role, created_at').eq('company_id', mine.company_id).order('created_at'),
    isAdmin
      ? supabase
          .from('company_invites')
          .select('id, email, role, expires_at')
          .eq('company_id', mine.company_id)
          .is('accepted_at', null)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (membersRes.error) {
    return (
      <main className="wide">
        <Link className="back" href="/dashboard">&larr; Dashboard</Link>
        <h1>Team</h1>
        <p className="error">Could not load your team. Refresh to try again.</p>
      </main>
    );
  }
  const members = membersRes.data ?? [];
  const invites = (invitesRes.data ?? []) as { id: string; email: string; role: string; expires_at: string }[];
  const now = Date.now();

  return (
    <main className="wide">
      <Link className="back" href="/dashboard">&larr; Dashboard</Link>
      <h1>Team</h1>
      <p className="sub">
        Everyone in your company who uses Rampup. New people you are onboarding don&apos;t need an account: they use their portal link.
      </p>

      {isAdmin && (
        <div className="card">
          <strong>Invite a colleague</strong>
          <InviteForm />
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <strong>Members ({members.length})</strong>
        {members.map((m) => (
          <MemberRow
            key={m.id}
            id={m.id}
            email={m.email}
            name={m.full_name}
            role={m.role}
            isMe={m.id === mine.id}
            canEdit={isAdmin}
          />
        ))}
      </div>

      {isAdmin && invites.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <strong>Waiting to accept ({invites.length})</strong>
          {invites.map((i) => (
            <InviteRow
              key={i.id}
              id={i.id}
              email={i.email}
              role={roleLabel(i.role)}
              expired={new Date(i.expires_at).getTime() <= now}
            />
          ))}
        </div>
      )}

      {!isAdmin && <p className="sub" style={{ marginTop: 16 }}>Only admins can invite people or change roles.</p>}
    </main>
  );
}
