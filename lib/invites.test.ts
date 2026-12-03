import { describe, expect, it } from 'vitest';
import { buildInviteEmail, isInviteRole, roleLabel } from './invites';
import { safeNext } from './site';

describe('safeNext', () => {
  it('keeps pages on this site', () => {
    expect(safeNext('/invite/abc')).toBe('/invite/abc');
    expect(safeNext('/reset-password')).toBe('/reset-password');
  });
  it('blocks other websites and junk', () => {
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext('//evil.example')).toBe('/dashboard');
    expect(safeNext('/\\evil.example')).toBe('/dashboard');
    expect(safeNext('javascript:alert(1)')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
    expect(safeNext('/' + 'a'.repeat(400))).toBe('/dashboard');
  });
});

describe('invites', () => {
  it('only accepts the three roles', () => {
    expect(isInviteRole('manager')).toBe(true);
    expect(isInviteRole('owner')).toBe(false);
    expect(roleLabel('admin')).toBe('Admin');
  });

  it('builds a safe invite email', () => {
    const m = buildInviteEmail({
      companyName: 'Acme <script>\r\nBcc: x@y.com',
      inviterEmail: 'boss@acme.com',
      role: 'manager',
      link: 'https://app.example/invite/' + 'a'.repeat(64),
    });
    expect(m.subject).toBe("You're invited to join Acme script Bcc: x@y.com on Rampup");
    expect(m.subject).not.toMatch(/[\r\n<>]/);
    expect(m.html).not.toContain('<script>');
    expect(m.html).toContain('as a manager');
    expect(m.text).toContain('https://app.example/invite/');
    expect(m.text).toContain('14 days');
  });
});
