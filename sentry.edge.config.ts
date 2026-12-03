import * as Sentry from '@sentry/nextjs';
import { PRIVATE_DATA_COLLECTION, scrubEvent, sentryDsn } from './lib/sentry-scrub';

const dsn = sentryDsn();

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.VERCEL_ENV || 'development',
  tracesSampleRate: 0.1,
  dataCollection: PRIVATE_DATA_COLLECTION,
  beforeSend: (event) => scrubEvent(event),
  beforeSendTransaction: (event) => scrubEvent(event),
});
