import Link from 'next/link';

/** Rampup's mark: a rising check line in a teal square. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0f766e" />
      <path d="M8 22.5 14 16.5l4 4 6.5-9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="11.5" r="2.2" fill="#5eead4" />
    </svg>
  );
}

export default function Logo({ href = '/', size = 28 }: { href?: string | null; size?: number }) {
  const inner = (
    <>
      <LogoMark size={size} />
      <span>Rampup</span>
    </>
  );
  return href ? (
    <Link href={href} className="logo" aria-label="Rampup home">
      {inner}
    </Link>
  ) : (
    <span className="logo">{inner}</span>
  );
}
