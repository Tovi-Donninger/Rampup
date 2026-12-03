import type { Metadata } from 'next';
import { SITE } from '@/lib/site';
import LegalPage from '../legal-page';

export const metadata: Metadata = { title: 'Privacy Policy | Rampup' };

export default function PrivacyPage() {
  const s = SITE;
  return (
    <LegalPage title="Privacy Policy">
      <p>
        This policy explains what personal information {s.name} handles, why, and your choices. {s.name} is provided by{' '}
        {s.operator}, {s.country}. Contact: <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a>.
      </p>

      <h2>Two kinds of information</h2>
      <p>
        <strong>Account information</strong> about the people who use {s.name} at a company: email address, name if given,
        role, and the company&apos;s name, country, timezone and email settings. For this information we decide how it is used
        (we are the &ldquo;controller&rdquo;).
      </p>
      <p>
        <strong>Customer Data</strong> that companies enter about the people they onboard: name, email, role, start date,
        manager, task progress, form answers and acknowledgements. For this information the company is in charge (the
        &ldquo;controller&rdquo;) and we only process it on its behalf and following its instructions (we are the
        &ldquo;processor&rdquo;). If you are being onboarded and have a question about your information, please ask the company
        that is onboarding you first; we will help them answer.
      </p>

      <h2>What we use it for</h2>
      <ul>
        <li>To run the Service: sign-in, showing tasks, the portal link, reminders and reports.</li>
        <li>To send service emails: account confirmation, password resets, invites, and task reminders.</li>
        <li>To bill paid plans (through Polar, see below).</li>
        <li>To keep the Service secure and fix errors.</li>
      </ul>
      <p>We do not sell personal information, do not use it for advertising, and do not use Customer Data to train AI models.</p>

      <h2>Who helps us run the Service</h2>
      <p>We use these providers, each bound to protect the data and use it only to provide their service to us:</p>
      <ul>
        <li><strong>Supabase</strong>: database and sign-in. Data is stored in the European Union (Frankfurt, Germany).</li>
        <li><strong>Vercel</strong>: hosting the website.</li>
        <li><strong>Resend</strong>: sending emails.</li>
        <li><strong>Sentry</strong>: error tracking. We set it up so it does not collect names, email addresses, IP addresses or portal links.</li>
        <li><strong>Polar</strong>: payments for paid plans, as merchant of record. Card details go directly to Polar and its payment processor; we never see them.</li>
      </ul>
      <p>
        Some of these providers may process data outside your country, including in the United States. Where that happens we rely
        on their standard contractual protections for international transfers.
      </p>

      <h2>Cookies</h2>
      <p>
        We only use cookies that are needed to keep you signed in. We do not use advertising or tracking cookies. People using a
        portal link don&apos;t need any cookies.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep account information and Customer Data while the company account is open. When a company asks us to delete its
        account, we delete its data within 30 days, except billing records we must keep by law. Backups are overwritten on a
        rolling basis.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit and at rest. Each company can only access its own data, enforced in the database itself.
        Portal links are long random codes that we store only in scrambled (hashed) form; they can be switched off at any time
        and stop working when an onboarding ends.
      </p>

      <h2>Your rights</h2>
      <p>
        Depending on where you live (for example under Israel&apos;s Privacy Protection Law or the EU/UK GDPR), you can ask to see,
        correct or delete your information, or object to how it is used. Email{' '}
        <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a>. We answer within 30 days. You can also complain to your local
        data protection authority.
      </p>

      <h2>Changes</h2>
      <p>If we make important changes to this policy we will tell account admins by email before they apply.</p>
    </LegalPage>
  );
}
