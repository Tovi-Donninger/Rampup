import { describe, expect, it } from 'vitest';
import { fmtDay, initials, onboardingBadge, pct, taskBadge } from './format';

describe('format helpers', () => {
  it('formats calendar days', () => {
    expect(fmtDay('2026-12-03')).toBe('Dec 3');
    expect(fmtDay('2027-01-15', '2026-12-03')).toBe('Jan 15, 2027');
    expect(fmtDay('2026-01-15', '2026-12-03')).toBe('Jan 15');
    expect(fmtDay(null)).toBe('');
    expect(fmtDay('soon')).toBe('soon');
  });
  it('makes initials', () => {
    expect(initials('Dana Levi')).toBe('DL');
    expect(initials('Dana Bat Levi')).toBe('DL');
    expect(initials('sam@example.com')).toBe('S');
    expect(initials('')).toBe('?');
  });
  it('computes percentages and badges', () => {
    expect(pct(1, 3)).toBe(33);
    expect(pct(0, 0)).toBe(0);
    expect(onboardingBadge('active').label).toBe('Active');
    expect(taskBadge('blocked').cls).toBe('red');
    expect(taskBadge('whatever').label).toBe('Not started');
  });
});
