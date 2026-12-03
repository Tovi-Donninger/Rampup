import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { roleLabel } from '@/lib/invites';
import { AcceptInvite, SignOutAndSwitch } from './accept';
import Logo from '@/components/logo';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Join your team | Rampup', robots: { index: false } };

type Info = { company_name: string; email: string; role: string; status: string };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[0-9a-f]{64}$/.test(token);
  const supabase = await createClient();
  const { data } = valid ? await supabase.rpc('invite_info', { p_token: token }).maybeSingle() : { data: null };
  const info = data as Info | null;
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!info) {
    return (
      <main className="auth">
        <div className="logo-wrap"><Logo /></div>
        <h1>Invite not found</h1>
        <p className="sub">This invite link is not valid. Check that you copied the whole link, or ask your admin to send a new one.</p>
      </main>
    );
  }
  if (info.status !== 'open') {
    return (
      <main className="auth">
        <div className="logo-wrap"><Logo /></div>
        <h1>{info.status === 'accepted' ? 'Invite already used' : 'Invite expired'}</h1>
        <p className="sub">
          {info.status === 'accepted'
            ? 'This invite has already been accepted. Sign in to continue.'
            : `This invite to ${info.company_name} has expired. Ask your admin to send a new one.`}
        </p>
        <p style={{ textAlign: 'center' }}><Link href="/login" className="btn">Sign in</Link></p>
      </main>
    );
  }

  const next = `/invite/${token}`;
  const userEmail = (user?.email ?? '').toLowerCase();

  return (
    <main className="auth">
        <div className="logo-wrap"><Logo /></div>
      <h1>Join {info.company_name}</h1>
      <p className="sub">
        You&apos;ve been invited to {info.company_name} on Rampup as a {roleLabel(info.role).toLowerCase()}.
      </p>
      <div className="card">
        {!user && (
          <>
            <p style={{ marginTop: 0 }}>This invite is for <strong>{info.email}</strong>. Sign in or create an account with that email to accept.</p>
            <Link className="btn big block" href={`/login?mode=signup&email=${encodeURIComponent(info.email)}&next=${encodeURIComponent(next)}`}>
              Create my account
            </Link>
            <p style={{ textAlign: 'center', marginBottom: 0 }}>
              <Link href={`/login?email=${encodeURIComponent(info.email)}&next=${encodeURIComponent(next)}`}>I already have an account</Link>
            </p>
          </>
        )}
        {user && userEmail === info.email.toLowerCase() && <AcceptInvite token={token} />}
        {user && userEmail !== info.email.toLowerCase() && (
          <>
            <p style={{ marginTop: 0 }}>
              You&apos;re signed in as <strong>{user.email}</strong>, but this invite is for <strong>{info.email}</strong>.
            </p>
            <SignOutAndSwitch next={`/login?email=${encodeURIComponent(info.email)}&next=${encodeURIComponent(next)}`} />
          </>
        )}
      </div>
    </main>
  );
}
