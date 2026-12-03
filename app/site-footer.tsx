import Link from 'next/link';
import { SITE } from '@/lib/site';

export default function SiteFooter() {
  return (
    <footer className="site-foot">
      <div>&copy; {new Date().getFullYear()} {SITE.name}</div>
      <nav>
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/refunds">Refunds</Link>
        <a href={`mailto:${SITE.supportEmail}`}>Contact</a>
      </nav>
    </footer>
  );
}
