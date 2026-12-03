import Link from 'next/link';
import { SITE } from '@/lib/site';
import SiteFooter from './site-footer';

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <header className="site-head">
        <Link href="/" className="brand">{SITE.name}</Link>
        <nav><Link href="/login">Sign in</Link></nav>
      </header>
      <main className="legal">
        <h1>{title}</h1>
        <p className="sub">Last updated: {SITE.legalUpdated}</p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
