import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE } from '@/lib/site';
import LegalPage from '../legal-page';

export const metadata: Metadata = { title: 'Terms of Service | Rampup' };

export default function TermsPage() {
  const s = SITE;
  return (
    <LegalPage title="Terms of Service">
      <p>
        These terms apply when you or your company use {s.name} (the &ldquo;Service&rdquo;) at {s.domain}. The Service is provided
        by {s.operator}, {s.country} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). By creating an account you agree to these terms on behalf of
        yourself and the company you set up or join.
      </p>

      <h2>1. What the Service does</h2>
      <p>
        {s.name} helps companies plan and track onboarding for new employees, contractors, clients and vendors: templates, task
        lists, a portal link for the new person, email reminders and reports.
      </p>

      <h2>2. Accounts</h2>
      <p>
        You must give a correct email address and keep your password safe. Admins of a company account decide who is invited and
        what role they have. You are responsible for activity under your account and your company&apos;s account. Tell us straight
        away at <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a> if you think someone has accessed it without permission.
      </p>

      <h2>3. Your data</h2>
      <p>
        You keep all rights to the information you and your colleagues put into the Service, including information about the
        people you onboard (&ldquo;Customer Data&rdquo;). You give us permission to store and process Customer Data only to provide
        the Service to you. You are responsible for having a lawful basis to enter that information and for telling the people
        concerned, as described in our <Link href="/privacy">Privacy Policy</Link>. Do not upload more sensitive personal data
        (such as health or criminal records) than you actually need.
      </p>

      <h2>4. Acceptable use</h2>
      <p>
        Do not use the Service to break the law, send spam, harass anyone, upload malware, try to access other customers&apos;
        data, or overload or reverse-engineer the Service. We may suspend accounts that do, and will tell you why where we can.
      </p>

      <h2>5. Plans and payment</h2>
      <p>
        The Free plan costs nothing. Paid plans are billed monthly in US dollars in advance. Payments are processed by our reseller,
        Polar (polar.sh), which acts as merchant of record: it charges your card, issues invoices and handles sales tax or VAT.
        Your plan renews automatically every month until you cancel. You can change plan or cancel at any time from the Billing
        page; a cancelled plan stays active until the end of the month already paid for and then moves to the Free plan. Refunds
        are covered by our <Link href="/refunds">Refund Policy</Link>. We may change prices with at least 30 days&apos; notice by
        email; the new price applies from your next billing month after that.
      </p>

      <h2>6. If you go over your plan</h2>
      <p>
        Each plan has a limit on how many onboardings can be active at once. When you reach it you can still finish existing
        onboardings, but you need to complete or cancel one, or upgrade, before starting another. Moving to a smaller plan never
        deletes your data.
      </p>

      <h2>7. Availability and changes</h2>
      <p>
        We work to keep the Service available and secure, but we do not promise it will be uninterrupted or error-free. We may
        improve or change features. If we ever stop the Service, we will give at least 30 days&apos; notice so you can export your data.
      </p>

      <h2>8. Ending your account</h2>
      <p>
        You can stop using the Service at any time. To delete your company account and its data, email{' '}
        <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a> from an admin&apos;s address. We delete Customer Data within 30 days
        of the request, except where the law requires us to keep it (for example billing records).
      </p>

      <h2>9. Liability</h2>
      <p>
        The Service is provided &ldquo;as is&rdquo;. To the extent the law allows, we are not liable for indirect or consequential
        loss, lost profits or lost data, and our total liability for any claim is limited to the amount you paid us in the 12
        months before the claim. Nothing in these terms limits liability that cannot be limited by law.
      </p>

      <h2>10. Changes to these terms</h2>
      <p>
        We may update these terms. If a change is significant we will email account admins at least 14 days before it applies.
        Continuing to use the Service after that means you accept the new terms.
      </p>

      <h2>11. Law and contact</h2>
      <p>
        These terms are governed by the laws of the State of {s.country}, and the courts of Tel Aviv-Jaffa have exclusive
        jurisdiction, unless the law of your country gives you a right to use your local courts. Questions:{' '}
        <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a>.
      </p>
    </LegalPage>
  );
}
