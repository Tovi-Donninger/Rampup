import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE } from '@/lib/site';
import LegalPage from '../legal-page';

export const metadata: Metadata = { title: 'Refund Policy | Rampup' };

export default function RefundsPage() {
  const s = SITE;
  return (
    <LegalPage title="Refund Policy">
      <p>
        {s.name} has a Free plan so you can try it before paying. Paid plans are monthly subscriptions, sold through our reseller
        Polar (polar.sh), which processes refunds.
      </p>
      <h2>Cancelling</h2>
      <p>
        You can cancel any time from <Link href="/dashboard/billing">Billing</Link> &rarr; Manage billing. Your plan stays active
        until the end of the month you have already paid for, then moves to the Free plan. You won&apos;t be charged again.
      </p>
      <h2>Refunds</h2>
      <ul>
        <li><strong>First payment:</strong> if you are not happy, ask within 14 days of your first paid month and we will refund it in full.</li>
        <li><strong>Charged by mistake</strong> (for example, you forgot to cancel and haven&apos;t used the paid features since): ask within 14 days of the charge and we will refund it.</li>
        <li>Otherwise we don&apos;t refund part-months, but you keep access until the end of the month.</li>
        <li>Nothing here limits rights you have under consumer protection law in your country.</li>
      </ul>
      <h2>How to ask</h2>
      <p>
        Email <a href={`mailto:${s.supportEmail}`}>{s.supportEmail}</a> from your account&apos;s email with your company name. Refunds
        go back to the original payment method, usually within 5 to 10 business days.
      </p>
    </LegalPage>
  );
}
