import * as Sentry from '@sentry/nextjs';
import { PRIVATE_DATA_COLLECTION, scrubEvent } from './lib/sentry-scrub';

// Only NEXT_PUBLIC_ values reach the browser.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || 'development',
  tracesSampleRate: 0.1,
  dataCollection: PRIVATE_DATA_COLLECTION,
  beforeSend: (event) => scrubEvent(event),
  beforeSendTransaction: (event) => scrubEvent(event),
  beforeBreadcrumb: (crumb) => scrubEvent({ breadcrumbs: [crumb] }).breadcrumbs[0],
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
