import Link from 'next/link';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { PLANS, planFeatures } from '@/lib/plans';
import { SITE } from '@/lib/site';
import {
  IconAlert,
  IconArrowRight,
  IconBell,
  IconBriefcase,
  IconChart,
  IconCheck,
  IconClock,
  IconForm,
  IconGlobe,
  IconHandshake,
  IconLink,
  IconMail,
  IconPeople,
  IconShield,
  IconTasks,
  IconTeam,
  IconTemplate,
  IconTruck,
  IconUserCheck,
} from '@/components/icons';
import SiteHeader from './site-header';
import SiteFooter from './site-footer';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Rampup: onboarding for every new employee, contractor, client and vendor',
  description:
    'Turn onboarding into a clear plan: who does what, by when. A no-login portal for the new person, automatic reminders and progress reports. Free to start.',
  openGraph: {
    title: 'Rampup: onboard every new person without the chase',
    description: 'Checklists, a no-login portal for the new person, automatic reminders and progress reports. Free to start.',
    url: '/',
    siteName: 'Rampup',
    type: 'website',
  },
};

const PAINS = [
  { title: 'Checklists everywhere', text: 'A spreadsheet here, an email thread there, a doc nobody updated. Every onboarding is done a little differently.' },
  { title: 'Endless chasing', text: 'You spend the first weeks reminding people to sign, send, set up and reply. It is nobody’s job, so it’s everybody’s problem.' },
  { title: 'No idea where things stand', text: 'Is the laptop ordered? Did they sign the policy? You only find out when something is already late.' },
];

const AUDIENCES = [
  { icon: IconUserCheck, title: 'Employees', text: 'From signed offer to fully productive.', points: ['Paperwork and policies', 'Equipment and accounts', 'First-week and 30/60/90 plans'] },
  { icon: IconBriefcase, title: 'Contractors', text: 'Get freelancers working in days, not weeks.', points: ['Agreements and NDAs', 'Tax and payment details', 'Access, briefs and kick-off'] },
  { icon: IconHandshake, title: 'Clients', text: 'A smooth start that sets the tone.', points: ['Kick-off and contacts', 'Information you need from them', 'Approvals and sign-offs'] },
  { icon: IconTruck, title: 'Vendors', text: 'Approved suppliers without the back-and-forth.', points: ['Company and bank documents', 'Compliance checks', 'Internal approvals'] },
];

const STEPS = [
  { title: 'Pick a template', text: 'Start from a ready-made plan for employees, contractors, clients, vendors or remote staff, and make it yours.' },
  { title: 'Start an onboarding', text: 'Enter a name, email and start date. Every task gets an owner and a real due date automatically.' },
  { title: 'Send the portal link', text: 'The new person gets a private page to complete their part. No account, no password, works on any phone.' },
  { title: 'Watch it happen', text: 'Rampup reminds people when things are due. You see who is on track and what is waiting on whom.' },
];

const FEATURES = [
  { icon: IconTemplate, title: 'Reusable templates', text: 'Phases, tasks, owners and due dates relative to the start date. Edit a template any time: onboardings already running are never affected.' },
  { icon: IconForm, title: 'More than checkboxes', text: 'Simple to-dos, questions for the new person to answer, policies to acknowledge, and approvals by the right person.' },
  { icon: IconTasks, title: '“My tasks” for everyone', text: 'Managers and colleagues see exactly what is theirs: overdue, due today and coming up, across every onboarding.' },
  { icon: IconBell, title: 'Automatic reminders', text: 'A short email when something is due or overdue, never more than once every few days. No nagging by hand.' },
  { icon: IconChart, title: 'Progress reports', text: 'Average progress, overdue tasks, who they are waiting on, and who starts in the next two weeks.' },
  { icon: IconTeam, title: 'Your whole team, one price', text: 'Invite admins, managers and members. Pricing is per company, never per seat.' },
  { icon: IconMail, title: 'Emails in your name', text: 'Reminders to new people show your company name and reply-to address. On Team and Business, send from your own domain.' },
  { icon: IconShield, title: 'Private by design', text: 'Each company only ever sees its own data. Portal links can be turned off any time and stop working when an onboarding ends.' },
  { icon: IconGlobe, title: 'Works for any company', text: 'Any industry, any country, any kind of new start. Dates follow your company’s time zone.' },
];

const FAQ = [
  { q: 'Does the new person need to create an account?', a: 'No. They get a private link to their own page where they can tick off tasks, answer questions and acknowledge policies. It works on any phone or computer, and you can turn the link off at any time.' },
  { q: 'What counts as an “active onboarding”?', a: 'One person who is currently being onboarded. As soon as an onboarding is completed or cancelled it no longer counts, so the Free plan can be used again and again.' },
  { q: 'Do you charge per user?', a: 'No. Every plan is one flat monthly price per company, with unlimited team members and templates.' },
  { q: 'Can I change a template after people have started?', a: 'Yes. Each onboarding gets its own copy of the tasks when it starts, so editing a template never changes onboardings already in progress.' },
  { q: 'Who sends the reminder emails?', a: 'Rampup sends them automatically, showing your company name, with replies going to the address you choose. On Team and Business they can come from your own email domain.' },
  { q: 'Can I cancel any time?', a: 'Yes. Cancel from your billing page in a couple of clicks; your plan stays active until the end of the period you paid for. Your first payment is refundable within 14 days.' },
  { q: 'Where is my data stored?', a: 'In a secure database hosted in the European Union (Frankfurt). Payments are handled by Polar, our payment provider, so we never see your card details.' },
];

function Tick() {
  return <span className="tick"><IconCheck size={13} /></span>;
}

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
  const startHref = signedIn ? '/dashboard' : '/login?mode=signup';

  return (
    <>
      <SiteHeader signedIn={signedIn} landing />

      <main className="landing">
        {/* Hero */}
        <section className="l-hero">
          <div className="container">
            <div className="copy">
              <span className="eyebrow">Onboarding for employees, contractors, clients and vendors</span>
              <h1>
                Onboard every new person <span className="hl">without the chase.</span>
              </h1>
              <p className="lead">
                {SITE.name} turns onboarding into a clear plan: what needs to happen, who does it and by when. New people get a simple
                page to do their part, and everyone gets reminded automatically. No more spreadsheets and follow-up emails.
              </p>
              <div className="cta-row">
                <Link href={startHref} className="btn big">
                  {signedIn ? 'Go to your dashboard' : 'Start free'} <IconArrowRight size={18} />
                </Link>
                <a href="#how" className="btn big secondary">See how it works</a>
              </div>
              <div className="cta-note">
                <span><IconCheck size={15} /> Free plan, no time limit</span>
                <span><IconCheck size={15} /> No credit card needed</span>
                <span><IconCheck size={15} /> Ready-made templates</span>
              </div>
            </div>

            <div className="mock" aria-hidden="true">
              <div className="mock-bar">
                <i /><i /><i />
                <span className="url">getrampup.com/dashboard</span>
              </div>
              <div className="mock-body">
                <div className="mock-side">
                  <div className="it on"><IconPeople size={14} /> Onboardings</div>
                  <div className="it"><IconTasks size={14} /> My tasks</div>
                  <div className="it"><IconTemplate size={14} /> Templates</div>
                  <div className="it"><IconChart size={14} /> Reports</div>
                  <div className="it"><IconTeam size={14} /> Team</div>
                </div>
                <div className="mock-main">
                  <h4>People onboarding now</h4>
                  <div className="mock-stats">
                    <div><b>7</b>Active onboardings</div>
                    <div><b>68%</b>Average progress</div>
                    <div><b className="red">2</b>Overdue tasks</div>
                  </div>
                  {[
                    { n: 'Maya Cohen', i: 'MC', r: 'Product designer · Employee', p: 82 },
                    { n: 'Northwind Ltd', i: 'NL', r: 'New client · Client', p: 45 },
                    { n: 'Daniel Ortiz', i: 'DO', r: 'Freelance developer · Contractor', p: 100 },
                    { n: 'BrightPack', i: 'BP', r: 'Packaging supplier · Vendor', p: 20 },
                  ].map((x) => (
                    <div className="mock-row" key={x.n}>
                      <div className="avatar">{x.i}</div>
                      <div className="who"><b>{x.n}</b><span>{x.r}</span></div>
                      <div className="pg">
                        <small>{x.p}% done</small>
                        <div className="progress sm"><span style={{ width: `${x.p}%` }} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem */}
        <section className="l-section">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">The problem</span>
              <h2>Onboarding shouldn’t live in spreadsheets and inboxes</h2>
              <p>
                A new person’s first weeks decide how quickly they become productive, and what they think of you. Yet for most
                companies, onboarding is a scattered list of to-dos that someone has to chase by hand.
              </p>
            </div>
            <div className="pain">
              {PAINS.map((p) => (
                <div className="item" key={p.title}>
                  <div className="x"><IconAlert size={17} /></div>
                  <h3>{p.title}</h3>
                  <p>{p.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Audiences */}
        <section className="l-section tint">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">One tool for every new start</span>
              <h2>Not just new hires. Everyone who joins your business.</h2>
              <p>Most onboarding tools stop at employees. {SITE.name} works the same way for anyone you need to get up and running.</p>
            </div>
            <div className="audiences">
              {AUDIENCES.map((a) => (
                <div className="aud" key={a.title}>
                  <div className="ic"><a.icon size={20} /></div>
                  <h3>{a.title}</h3>
                  <p>{a.text}</p>
                  <ul>
                    {a.points.map((pt) => (
                      <li key={pt}><IconCheck size={14} />{pt}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="l-section" id="how">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">How it works</span>
              <h2>Up and running in minutes</h2>
              <p>No setup project, no training. If you can make a checklist, you can use {SITE.name}.</p>
            </div>
            <div className="steps">
              {STEPS.map((s, i) => (
                <div className="step" key={s.title}>
                  <div className="n">{i + 1}</div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Showcase */}
        <section className="l-section tint">
          <div className="container">
            <div className="split">
              <div className="split-copy">
                <span className="eyebrow"><IconLink size={14} /> The new person’s portal</span>
                <h2>A welcoming first step, with nothing to install</h2>
                <p>
                  Every new person gets a private link to their own page. They see exactly what you need from them and when, and
                  can do it from their phone in minutes.
                </p>
                <ul className="checks">
                  <li><Tick />No account or password to remember</li>
                  <li><Tick />Tick off tasks, answer questions, acknowledge policies</li>
                  <li><Tick />Shows your company name, not ours</li>
                  <li><Tick />Turn the link off any time; it stops when onboarding ends</li>
                </ul>
              </div>
              <div className="visual" aria-hidden="true">
                <div className="phone">
                  <div className="ph-hero">
                    <small>Acme Studio</small>
                    <b>Welcome, Maya!</b>
                    <div className="progress"><span style={{ width: '60%' }} /></div>
                  </div>
                  <div className="ph-list">
                    <div className="ph-task"><div className="c d"><IconCheck size={11} /></div><div><b>Sign your employment contract</b><span>Done</span></div></div>
                    <div className="ph-task"><div className="c d"><IconCheck size={11} /></div><div><b>Read the code of conduct</b><span>Acknowledged</span></div></div>
                    <div className="ph-task"><div className="c" /><div><b>What laptop setup do you prefer?</b><span>Due Jan 5</span><div className="ph-btn">Send answer</div></div></div>
                    <div className="ph-task"><div className="c" /><div><b>Share your bank details for payroll</b><span>Due Jan 7</span></div></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="split flip">
              <div className="split-copy">
                <span className="eyebrow"><IconBell size={14} /> Automatic reminders</span>
                <h2>Stop chasing. Rampup does the follow-up.</h2>
                <p>
                  When a task is due or overdue, the right person gets a short, friendly email with a link straight to it. Your
                  team gets reminders for their tasks; new people for theirs.
                </p>
                <ul className="checks">
                  <li><Tick />Sent automatically every morning</li>
                  <li><Tick />Never more than once every few days per task</li>
                  <li><Tick />Replies go to the person you choose</li>
                </ul>
              </div>
              <div className="visual" aria-hidden="true">
                <div className="email-card">
                  <div className="hdr">
                    <div className="avatar">AS</div>
                    <div>
                      <b>Acme Studio People Team via Rampup</b>
                      <span>to maya@example.com</span>
                    </div>
                  </div>
                  <b>Hi Maya, 2 things are waiting for you</b>
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    • What laptop setup do you prefer? (due Monday)<br />
                    • Share your bank details for payroll (due Wednesday)
                  </p>
                  <span className="pill">Open my onboarding</span>
                </div>
              </div>
            </div>

            <div className="split">
              <div className="split-copy">
                <span className="eyebrow"><IconChart size={14} /> Progress at a glance</span>
                <h2>Know who’s on track before anyone asks</h2>
                <p>
                  See every onboarding in one place: how far along each person is, what is overdue, and exactly who it is waiting
                  on. Step in early, not after the first day goes wrong.
                </p>
                <ul className="checks">
                  <li><Tick />Progress by person and by phase</li>
                  <li><Tick />Overdue tasks with the person responsible</li>
                  <li><Tick />Who starts in the next two weeks</li>
                </ul>
              </div>
              <div className="visual" aria-hidden="true">
                <div className="mock-stats" style={{ marginBottom: 0 }}>
                  <div><b>7</b>Active</div>
                  <div><b>68%</b>Avg. progress</div>
                  <div><b className="red">2</b>Overdue</div>
                </div>
                <div className="mini-report">
                  <div className="r">
                    <div className="avatar" style={{ width: 30, height: 30, fontSize: '.72rem' }}>NL</div>
                    <div className="who"><b>Northwind Ltd</b><span>Waiting on: the client · Signed contract</span></div>
                    <span className="badge red">2 days late</span>
                  </div>
                  <div className="r">
                    <div className="avatar" style={{ width: 30, height: 30, fontSize: '.72rem' }}>BP</div>
                    <div className="who"><b>BrightPack</b><span>Waiting on: Finance · Approve supplier</span></div>
                    <span className="badge amber">Due today</span>
                  </div>
                  <div className="r">
                    <div className="avatar" style={{ width: 30, height: 30, fontSize: '.72rem' }}>MC</div>
                    <div className="who"><b>Maya Cohen</b><span>Next: Laptop setup · Monday</span></div>
                    <span className="badge green">On track</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="l-section" id="features">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">Features</span>
              <h2>Everything you need, nothing you don’t</h2>
              <p>Simple enough to start today, complete enough to run every onboarding in your company.</p>
            </div>
            <div className="features">
              {FEATURES.map((f) => (
                <div className="feature" key={f.title}>
                  <div className="ic"><f.icon size={19} /></div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section className="l-section tint" id="pricing">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">Pricing</span>
              <h2>Simple, flat pricing per company</h2>
              <p>Not per user. Invite your whole team on every plan. Start free and upgrade when you onboard more people at once.</p>
            </div>
            <div className="pricing">
              {PLANS.map((p) => (
                <div key={p.id} className={`plan${p.id === 'team' ? ' featured' : ''}`}>
                  {p.id === 'team' && <span className="tag">Recommended</span>}
                  <h3>{p.name}</h3>
                  <div className="price">
                    ${p.priceCents / 100}
                    <small> /month</small>
                  </div>
                  <p className="blurb">{p.blurb}</p>
                  <ul>
                    {[...planFeatures(p), 'Unlimited team members and templates'].map((f) => (
                      <li key={f}><IconCheck size={15} />{f}</li>
                    ))}
                  </ul>
                  <Link href={signedIn ? '/dashboard/billing' : '/login?mode=signup'} className={`btn${p.id === 'team' ? '' : ' secondary'}`}>
                    {p.priceCents === 0 ? 'Start free' : signedIn ? `Choose ${p.name}` : `Start with ${p.name}`}
                  </Link>
                </div>
              ))}
            </div>
            <p className="pricing-note">
              Prices in US dollars. Cancel any time. An “active onboarding” is one person currently being onboarded; finished or
              cancelled ones don’t count.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="l-section" id="faq">
          <div className="container">
            <div className="l-head">
              <span className="eyebrow">Questions</span>
              <h2>Frequently asked questions</h2>
            </div>
            <div className="faq">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
              <p className="muted" style={{ textAlign: 'center', marginTop: 28 }}>
                Something else? Email us at <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>.
              </p>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section style={{ padding: '0 20px 88px' }}>
          <div className="final-cta">
            <h2>Give every new person a great start</h2>
            <p>Set up your first onboarding in a few minutes. Free for up to two people at a time, for as long as you like.</p>
            <div className="cta-row">
              <Link href={startHref} className="btn big">
                {signedIn ? 'Go to your dashboard' : 'Start free'} <IconArrowRight size={18} />
              </Link>
            </div>
            <div className="cta-note">
              <span><IconClock size={15} /> Takes about 5 minutes</span>
              <span><IconCheck size={15} /> No credit card needed</span>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
