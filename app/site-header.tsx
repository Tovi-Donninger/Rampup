import Link from 'next/link';
import Logo from '@/components/logo';

export default function SiteHeader({ signedIn = false, bordered = false, landing = false }: { signedIn?: boolean; bordered?: boolean; landing?: boolean }) {
  const hash = (h: string) => (landing ? h : `/${h}`);
  return (
    <header className={`site-head${bordered ? ' bordered' : ''}`}>
      <div className="inner">
        <Logo />
        <nav aria-label="Site">
          <a href={hash('#how')} className="hide-sm">How it works</a>
          <a href={hash('#features')} className="hide-sm">Features</a>
          <a href={hash('#pricing')} className="hide-sm">Pricing</a>
          {signedIn ? (
            <Link href="/dashboard" className="btn">Go to dashboard</Link>
          ) : (
            <>
              <Link href="/login">Sign in</Link>
              <Link href="/login?mode=signup" className="btn">Start free</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
