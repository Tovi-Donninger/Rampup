'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <main className="auth">
      <h1>Something went wrong</h1>
      <p className="sub">Please try again. If it keeps happening, contact support.</p>
      <p style={{ textAlign: 'center' }}>
        <button onClick={() => reset()}>Try again</button>
      </p>
    </main>
  );
}
