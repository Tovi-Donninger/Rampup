import { describe, expect, it } from 'vitest';
import { buildReminderEmails, type Candidate } from './reminders';

const c = (over: Partial<Candidate>): Candidate => ({
  task_id: Math.random().toString(36),
  task_title: 'Task',
  due_date: '2026-12-03',
  company_today: '2026-12-03',
  recipient_email: 'tovi@example.com',
  recipient_name: 'Tovi Donninger',
  recipient_kind: 'member',
  person_name: 'Dana',
  onboarding_id: 'o1',
  company_name: 'Elite Systems',
  company_id: 'c1',
  sender_name: null,
  reply_to: null,
  from_email: null,
  ...over,
});

const FROM = 'Rampup <onboarding@resend.dev>';

describe('buildReminderEmails', () => {
  it('sends one email per recipient with all their tasks', () => {
    const emails = buildReminderEmails(
      [
        c({ task_title: 'Kickoff', due_date: '2026-12-04' }),
        c({ task_title: 'Laptop', due_date: '2026-12-01' }),
        c({ recipient_email: 'TOVI@example.com', task_title: 'Access' }),
        c({ recipient_email: 'avi@example.com', recipient_name: 'Avi', task_title: 'Other' }),
      ],
      'https://app.test/',
      FROM,
    );
    expect(emails).toHaveLength(2);
    const tovi = emails.find((e) => e.to.toLowerCase() === 'tovi@example.com')!;
    expect(tovi.taskIds).toHaveLength(3);
    expect(tovi.subject).toBe('Rampup: 1 overdue onboarding task and 2 due soon');
    expect(tovi.text).toContain('Hi Tovi,');
    expect(tovi.text.indexOf('Laptop')).toBeLessThan(tovi.text.indexOf('Kickoff'));
    expect(tovi.text).toContain('overdue (was due 2026-12-01)');
    expect(tovi.text).toContain('due tomorrow (2026-12-04)');
    expect(tovi.text).toContain('https://app.test/dashboard/tasks');
  });

  it('writes a friendly email to the new person without dashboard links', () => {
    const [e] = buildReminderEmails(
      [c({ recipient_kind: 'onboardee', recipient_email: 'dana@example.com', recipient_name: 'Dana Levi', task_title: 'Sign contract' })],
      'https://app.test',
      FROM,
    );
    expect(e.subject).toBe('Elite Systems: 1 onboarding task waiting for you');
    expect(e.text).toContain('Hi Dana,');
    expect(e.html).not.toContain('/dashboard');
  });

  it('escapes names and titles in the HTML', () => {
    const [e] = buildReminderEmails([c({ task_title: '<script>x</script>', person_name: 'A & B' })], 'https://app.test', FROM);
    expect(e.html).not.toContain('<script>');
    expect(e.html).toContain('&lt;script&gt;');
    expect(e.html).toContain('A &amp; B');
  });

  it('skips rows without an email address', () => {
    expect(buildReminderEmails([c({ recipient_email: '' })], 'https://app.test', FROM)).toHaveLength(0);
  });

  it('sends team emails from Rampup and new-person emails as the company', () => {
    const emails = buildReminderEmails(
      [c({}), c({ recipient_kind: 'onboardee', recipient_email: 'dana@example.com', recipient_name: 'Dana' })],
      'https://app.test',
      FROM,
    );
    expect(emails.find((e) => e.to === 'tovi@example.com')!.from).toBe(FROM);
    const dana = emails.find((e) => e.to === 'dana@example.com')!;
    expect(dana.from).toBe('"Elite Systems via Rampup" <onboarding@resend.dev>');
    expect(dana.replyTo).toBeUndefined();
    expect(dana.fallbackFrom).toBeUndefined();
    expect(dana.text).toContain('ask your contact for a new one');
  });

  it('uses the sender name, reply-to and verified domain for new people', () => {
    const [e] = buildReminderEmails(
      [
        c({
          recipient_kind: 'onboardee',
          recipient_email: 'dana@example.com',
          sender_name: 'Elite People Team',
          reply_to: 'hr@elite.co.il',
          from_email: 'onboarding@elite.co.il',
        }),
      ],
      'https://app.test',
      FROM,
    );
    expect(e.from).toBe('"Elite People Team" <onboarding@elite.co.il>');
    expect(e.replyTo).toBe('hr@elite.co.il');
    expect(e.fallbackFrom).toBe('"Elite People Team via Rampup" <onboarding@resend.dev>');
    expect(e.text).toContain('Just reply to this email');
  });

  it('keeps companies apart when one address appears in two companies', () => {
    const emails = buildReminderEmails(
      [
        c({ recipient_kind: 'onboardee', recipient_email: 'dana@example.com', company_id: 'c1', company_name: 'Elite Systems' }),
        c({ recipient_kind: 'onboardee', recipient_email: 'dana@example.com', company_id: 'c2', company_name: 'Other Ltd' }),
      ],
      'https://app.test',
      FROM,
    );
    expect(emails).toHaveLength(2);
    expect(emails.map((e) => e.subject).sort()).toEqual([
      'Elite Systems: 1 onboarding task waiting for you',
      'Other Ltd: 1 onboarding task waiting for you',
    ]);
  });
});
