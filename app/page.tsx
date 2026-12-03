import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { PLANS, formatPrice, planFeatures } from '@/lib/plans';
import { SITE } from '@/lib/site';
import SiteFooter from './site-footer';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Rampup: onboarding checklists, portals and reminders for every new person',
  description:
    'Plan onboarding once, then run it for every new employee, contractor, client or vendor. Checklists, a no-login portal for the new person, reminders and reports.',
};

const FEATURES = [
  { title: 'Templates for every kind of start', text: 'Ready-made plans for employees, contractors, remote staff, clients and vendors. Change phases, tasks, owners and due dates to fit your company.' },
  { title: 'A portal for the new person', text: 'They get a private link: no account, no password. They see what to do, tick things off, acknowledge policies and fill in forms.' },
  { title: 'Everyone knows what is theirs', text: 'Tasks go to the new person, their manager or a named colleague. Each person sees their own list of what is overdue, due today and coming up.' },
  { title: 'Reminders that go out by themselves', text: 'A short email when something is due or overdue, at most every few days. Sent in your company name.' },
  { title: 'See progress at a glance', text: 'Who is on track, who is behind, and what is waiting on whom, across all onboardings.' },
  { title: 'Safe by design', text: 'Each company only ever sees its own data. Portal links can be turned off at any time and stop working when an onboarding ends.' },
];

export default async function Home() {
  let signedIn = false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedIn = Boolean(user);
  } catch {
    signedIn = false;
  }

  return (
    <>
      <header className="site-head">
        <Link href="/" className="brand">{SITE.name}</Link>
        <nav>
          <a href="#pricing">Pricing</a>
          {signedIn ? <Link href="/dashboard">Dashboard</Link> : <Link href="/login">Sign in</Link>}
        </nav>
      </header>

      <main className="landing">
        <section className="hero">
          <h1>Every new person, ready faster.</h1>
          <p className="lead">
            {SITE.name} turns onboarding into a clear plan: what needs to happen, who does it and by when, for new employees,
            contractors, clients and vendors. No more spreadsheets and chasing people by email.
          </p>
          <div className="cta">
            <Link className="btn big" href={signedIn ? '/dashboard' : '/login?mode=signup'}>
              {signedIn ? 'Go to your dashboard' : 'Start free'}
            </Link>
            <span className="muted">Free for up to 2 onboardings at a time. No card needed.</span>
          </div>
        </section>

        <section className="features">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </section>

        <section className="how">
          <h2>How it works</h2>
          <ol>
            <li><strong>Pick a template</strong> and adjust it to how your company works.</li>
            <li><strong>Start an onboarding</strong> for a new person. Tasks and dates are filled in for you.</li>
            <li><strong>Send them their portal link.</strong> Everyone gets their own tasks and gentle reminders.</li>
            <li><strong>Watch progress</strong> and step in where something is stuck.</li>
          </ol>
        </section>

        <section id="pricing" className="pricing-section">
          <h2>Simple pricing</h2>
          <p className="muted">One flat price per company, not per user. Invite your whole team. Prices in US dollars; cancel any time.</p>
          <div className="pricing">
            {PLANS.map((p) => (
              <div key={p.id} className={`plan${p.id === 'team' ? ' featured' : ''}`}>
                <h3>{p.name}</h3>
                <div className="price">{formatPrice(p.priceCents)}</div>
                <p className="muted">{p.blurb}</p>
                <ul>
                  {planFeatures(p).map((f) => <li key={f}>{f}</li>)}
                  <li>Unlimited team members and templates</li>
                </ul>
              </div>
            ))}
          </div>
          <p className="muted">
            An &ldquo;active onboarding&rdquo; is one person currently being onboarded. Finished or cancelled onboardings don&apos;t count.
          </p>
          <div className="cta">
            <Link className="btn big" href={signedIn ? '/dashboard/billing' : '/login?mode=signup'}>
              {signedIn ? 'See your plan' : 'Start free'}
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
