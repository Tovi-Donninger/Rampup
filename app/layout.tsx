import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Rampup',
  description: 'Onboarding that gets new people productive faster.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
