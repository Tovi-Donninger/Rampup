'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

// Shown only if the whole app shell fails; reports the error to Sentry.
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', padding: 48 }}>
        <h1>Something went wrong</h1>
        <p>Please refresh the page. If it keeps happening, contact support.</p>
      </body>
    </html>
  );
}
