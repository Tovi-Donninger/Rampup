import { describe, it, expect } from 'vitest';
import { validateEmail, validatePassword, validateCompanyName } from './validation';

describe('validation', () => {
  it('accepts and normalizes a good email', () => {
    expect(validateEmail('  Ann@Example.com ')).toEqual({ ok: true, value: 'ann@example.com' });
  });
  it('rejects bad emails', () => {
    expect(validateEmail('nope').ok).toBe(false);
    expect(validateEmail('').ok).toBe(false);
  });
  it('enforces password length 8-72', () => {
    expect(validatePassword('short').ok).toBe(false);
    expect(validatePassword('longenough').ok).toBe(true);
    expect(validatePassword('x'.repeat(73)).ok).toBe(false);
  });
  it('enforces company name length 1-120', () => {
    expect(validateCompanyName('   ').ok).toBe(false);
    expect(validateCompanyName('Acme').ok).toBe(true);
    expect(validateCompanyName('x'.repeat(121)).ok).toBe(false);
  });
});
