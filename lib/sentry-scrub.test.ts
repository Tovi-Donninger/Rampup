import { describe, expect, it } from 'vitest';
import { scrubEvent, scrubUrl } from './sentry-scrub';

const tok = 'ab'.repeat(32);

describe('scrubUrl', () => {
  it('hides portal tokens and leaves other URLs alone', () => {
    expect(scrubUrl(`https://x.app/portal/${tok}?a=1`)).toBe('https://x.app/portal/[token]?a=1');
    expect(scrubUrl('https://x.app/dashboard/tasks')).toBe('https://x.app/dashboard/tasks');
    expect(scrubUrl(undefined)).toBeUndefined();
  });
});

describe('scrubEvent', () => {
  it('cleans the request, transaction, messages, exceptions and breadcrumbs', () => {
    const e = scrubEvent({
      request: { url: `https://x.app/portal/${tok}`, headers: { Referer: `https://x.app/portal/${tok}` } },
      transaction: `/portal/${tok}`,
      message: `failed on /portal/${tok}`,
      exception: { values: [{ value: `boom at /portal/${tok}` }] },
      breadcrumbs: [{ message: `nav /portal/${tok}`, data: { url: `/portal/${tok}`, n: 1 } }],
    });
    expect(JSON.stringify(e)).not.toContain(tok);
    expect(e.breadcrumbs[0].data.n).toBe(1);
  });
});
