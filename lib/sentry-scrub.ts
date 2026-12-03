// Portal links carry their secret in the URL (/portal/<64 hex>). Never send that to Sentry.
const TOKEN = /\/portal\/[0-9a-fA-F]{16,}/g;

export function scrubUrl(s: string): string;
export function scrubUrl(s: string | undefined): string | undefined;
export function scrubUrl(s: string | undefined): string | undefined {
  return s === undefined ? s : s.replace(TOKEN, '/portal/[token]');
}

type AnyEvent = {
  request?: { url?: string; headers?: Record<string, string>; query_string?: unknown };
  transaction?: string;
  breadcrumbs?: { message?: string; data?: Record<string, unknown> }[];
  exception?: { values?: { value?: string }[] };
  message?: string;
};

/** Removes portal tokens from every place Sentry might carry a URL. Mutates and returns the event. */
export function scrubEvent<T>(event: T): T {
  const e = event as AnyEvent;
  if (e.request) {
    e.request.url = scrubUrl(e.request.url);
    if (e.request.headers) {
      for (const k of Object.keys(e.request.headers)) e.request.headers[k] = scrubUrl(e.request.headers[k]);
    }
  }
  e.transaction = scrubUrl(e.transaction);
  e.message = scrubUrl(e.message);
  for (const ex of e.exception?.values ?? []) ex.value = scrubUrl(ex.value);
  for (const b of e.breadcrumbs ?? []) {
    b.message = scrubUrl(b.message);
    if (b.data) {
      for (const k of Object.keys(b.data)) {
        const v = b.data[k];
        if (typeof v === 'string') b.data[k] = scrubUrl(v);
      }
    }
  }
  return event;
}

// Send errors only: no user details, cookies, headers, query strings or request/response bodies
// (bodies could contain a new person's form answers).
export const PRIVATE_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [] as never[],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
};

export function sentryDsn(): string | undefined {
  return process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN || undefined;
}
