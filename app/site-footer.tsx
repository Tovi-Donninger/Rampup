import Link from 'next/link';
import Logo from '@/components/logo';
import { SITE } from '@/lib/site';

export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="inner">
        <div>
          <Logo />
          <p className="tag">Onboarding checklists, a no-login portal and automatic reminders for every new employee, contractor, client and vendor.</p>
          <div>&copy; {new Date().getFullYear()} {SITE.name}</div>
        </div>
        <nav aria-label="Footer">
          <a href="/#pricing">Pricing</a>
          <Link href="/login">Sign in</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/refunds">Refunds</Link>
          <a href={`mailto:${SITE.supportEmail}`}>Contact</a>
        </nav>
      </div>
    </footer>
  );
}
