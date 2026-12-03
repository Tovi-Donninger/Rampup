import Link from 'next/link';

export default function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p className="sub">That page does not exist.</p>
      <Link href="/dashboard">Go to dashboard</Link>
    </main>
  );
}
