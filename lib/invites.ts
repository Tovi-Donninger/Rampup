import { SITE } from './site';

export type InviteRole = 'admin' | 'manager' | 'member';
export const INVITE_ROLES: { id: InviteRole; label: string; help: string }[] = [
  { id: 'member', label: 'Member', help: 'Does the tasks assigned to them.' },
  { id: 'manager', label: 'Manager', help: 'Starts onboardings, sends portal links, sees reports.' },
  { id: 'admin', label: 'Admin', help: 'Everything, plus templates, team, email settings and billing.' },
];

export function isInviteRole(v: unknown): v is InviteRole {
  return v === 'admin' || v === 'manager' || v === 'member';
}

export function roleLabel(v: string): string {
  return INVITE_ROLES.find((r) => r.id === v)?.label ?? v;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Removes line breaks and angle brackets so names can't break the email layout or headers. */
function clean(s: string, max = 120): string {
  return s.replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').trim().slice(0, max);
}

export function buildInviteEmail(opts: { companyName: string; inviterEmail: string; role: string; link: string }) {
  const company = clean(opts.companyName) || 'your company';
  const inviter = clean(opts.inviterEmail, 254);
  const role = roleLabel(opts.role).toLowerCase();
  const subject = `You're invited to join ${company} on ${SITE.name}`;
  const text = [
    `${inviter} invited you to join ${company} on ${SITE.name} as a ${role}.`,
    '',
    `${SITE.name} is where ${company} plans and tracks onboarding for new people.`,
    '',
    `Accept the invite: ${opts.link}`,
    '',
    'The link works for 14 days. If you did not expect this, you can ignore this email.',
  ].join('\n');
  const html = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:15px;line-height:1.5;color:#1c1917">
<p><strong>${esc(inviter)}</strong> invited you to join <strong>${esc(company)}</strong> on ${SITE.name} as a ${esc(role)}.</p>
<p>${SITE.name} is where ${esc(company)} plans and tracks onboarding for new people.</p>
<p><a href="${esc(opts.link)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Accept the invite</a></p>
<p style="color:#78716c;font-size:13px">The link works for 14 days. If you did not expect this, you can ignore this email.</p>
</div>`;
  return { subject, text, html };
}

/** Sends one email through Resend. Never throws. */
export async function sendEmail(msg: { to: string; subject: string; html: string; text: string }): Promise<{ ok: boolean; status: number }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, status: 0 };
  const from = process.env.RESEND_FROM || 'Rampup <onboarding@resend.dev>';
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
    });
    if (!res.ok) console.error('email: send failed', res.status, (await res.text()).slice(0, 200));
    return { ok: res.ok, status: res.status };
  } catch (err) {
    console.error('email: send failed', err instanceof Error ? err.message : String(err));
    return { ok: false, status: 0 };
  }
}
