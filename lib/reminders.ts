import { senderFor } from './email-settings';

export type Candidate = {
  task_id: string;
  task_title: string;
  due_date: string;
  company_today: string;
  recipient_email: string;
  recipient_name: string;
  recipient_kind: 'member' | 'onboardee';
  person_name: string;
  onboarding_id: string;
  company_name: string;
  company_id: string;
  sender_name: string | null;
  reply_to: string | null;
  from_email: string | null;
};

export type ReminderEmail = {
  to: string;
  from: string;
  replyTo?: string;
  /** Rampup's own sender, used if the company's own domain stops working. */
  fallbackFrom?: string;
  subject: string;
  html: string;
  text: string;
  taskIds: string[];
};

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function whenLabel(due: string, today: string): string {
  if (due < today) return `overdue (was due ${due})`;
  if (due === today) return 'due today';
  return `due tomorrow (${due})`;
}

/**
 * One email per recipient, per company and per kind (a member who is also an onboardee gets two, and someone
 * linked to two companies gets one from each). Emails to new people use the company's sender settings;
 * emails to the company's own team come from Rampup.
 */
export function buildReminderEmails(rows: Candidate[], appUrl: string, defaultFrom: string): ReminderEmail[] {
  const groups = new Map<string, Candidate[]>();
  for (const r of rows) {
    if (!r.recipient_email) continue;
    const key = `${r.company_id}|${r.recipient_kind}|${r.recipient_email.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  const emails: ReminderEmail[] = [];
  for (const list of groups.values()) {
    const first = list[0];
    const sorted = [...list].sort((a, b) => a.due_date.localeCompare(b.due_date));
    const overdue = sorted.filter((r) => r.due_date < r.company_today).length;
    const greeting = `Hi ${first.recipient_name.split(' ')[0]},`;

    if (first.recipient_kind === 'onboardee') {
      const sender = senderFor(
        { companyName: first.company_name, senderName: first.sender_name, replyTo: first.reply_to, fromEmail: first.from_email },
        defaultFrom,
      );
      const help = sender.replyTo
        ? 'Open the onboarding link you were sent to complete them. Questions, or lost the link? Just reply to this email.'
        : 'Open the onboarding link your contact sent you to complete them. If you cannot find it, ask your contact for a new one.';
      const subject = `${first.company_name}: ${sorted.length} onboarding task${sorted.length === 1 ? '' : 's'} waiting for you`;
      const lines = sorted.map((r) => `- ${r.task_title}: ${whenLabel(r.due_date, r.company_today)}`);
      const text = [
        greeting,
        '',
        `A quick reminder from ${first.company_name}. These onboarding tasks need you:`,
        ...lines,
        '',
        help,
      ].join('\n');
      const html = `<p>${esc(greeting)}</p><p>A quick reminder from ${esc(first.company_name)}. These onboarding tasks need you:</p><ul>${sorted
        .map((r) => `<li><strong>${esc(r.task_title)}</strong>: ${esc(whenLabel(r.due_date, r.company_today))}</li>`)
        .join('')}</ul><p>${esc(help)}</p>`;
      emails.push({
        to: first.recipient_email,
        from: sender.from,
        replyTo: sender.replyTo,
        fallbackFrom: sender.fallbackFrom,
        subject,
        html,
        text,
        taskIds: sorted.map((r) => r.task_id),
      });
      continue;
    }

    const subject = overdue
      ? `Rampup: ${overdue} overdue onboarding task${overdue === 1 ? '' : 's'}${sorted.length > overdue ? ` and ${sorted.length - overdue} due soon` : ''}`
      : `Rampup: ${sorted.length} onboarding task${sorted.length === 1 ? '' : 's'} due soon`;
    const base = appUrl.replace(/\/$/, '');
    const text = [
      greeting,
      '',
      'These onboarding tasks are waiting on you:',
      ...sorted.map((r) => `- ${r.task_title} (for ${r.person_name}): ${whenLabel(r.due_date, r.company_today)}`),
      '',
      `See all your tasks: ${base}/dashboard/tasks`,
    ].join('\n');
    const html = `<p>${esc(greeting)}</p><p>These onboarding tasks are waiting on you:</p><ul>${sorted
      .map(
        (r) =>
          `<li><strong>${esc(r.task_title)}</strong> for <a href="${esc(`${base}/dashboard/onboardings/${r.onboarding_id}`)}">${esc(r.person_name)}</a>: ${esc(
            whenLabel(r.due_date, r.company_today),
          )}</li>`,
      )
      .join('')}</ul><p><a href="${esc(`${base}/dashboard/tasks`)}">See all your tasks</a></p>`;
    emails.push({ to: first.recipient_email, from: defaultFrom, subject, html, text, taskIds: sorted.map((r) => r.task_id) });
  }
  return emails;
}
