import { describe, expect, it } from 'vitest';
import { todayIn } from './dates';

describe('todayIn', () => {
  // 23:30 UTC on Dec 2 is already 01:30 on Dec 3 in Israel.
  const lateUtc = new Date('2026-12-02T23:30:00Z');

  it('uses the company timezone, not UTC', () => {
    expect(todayIn('Asia/Jerusalem', lateUtc)).toBe('2026-12-03');
    expect(todayIn('UTC', lateUtc)).toBe('2026-12-02');
  });

  it('falls back to Israel time when the timezone is missing or unknown', () => {
    expect(todayIn(null, lateUtc)).toBe('2026-12-03');
    expect(todayIn('Not/AZone', lateUtc)).toBe('2026-12-03');
  });
});
