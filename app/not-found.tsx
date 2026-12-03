import Link from 'next/link';
import Logo from '@/components/logo';

export default function NotFound() {
  return (
    <main className="auth">
      <div className="logo-wrap"><Logo /></div>
      <h1>Page not found</h1>
      <p className="sub">That page doesn&apos;t exist or has moved.</p>
      <p style={{ textAlign: 'center' }}>
        <Link href="/dashboard" className="btn">Go to your dashboard</Link>
      </p>
    </main>
  );
}
