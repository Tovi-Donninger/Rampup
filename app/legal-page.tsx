import { SITE } from '@/lib/site';
import SiteFooter from './site-footer';
import SiteHeader from './site-header';

export default function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader bordered />
      <main className="legal">
        <h1>{title}</h1>
        <p className="sub">Last updated: {SITE.legalUpdated}</p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
