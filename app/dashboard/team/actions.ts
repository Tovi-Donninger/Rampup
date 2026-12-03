'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { appUrl } from '@/lib/app-url';
import { validateEmail } from '@/lib/validation';
import { buildInviteEmail, isInviteRole, sendEmail } from '@/lib/invites';

export type InviteResult =
  | { ok: true; link: string; emailed: boolean; email: string }
  | { ok: false; error: string };
export type ActionResult = { ok: true } | { ok: false; error: string };

const PATH = '/dashboard/team';

async function me() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, error: 'Your session has ended. Please sign in again.' as const };
  const { data: mem } = await supabase
    .from('members')
    .select('id, company_id, role, email, companies(name)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();
  if (!mem) return { supabase, error: 'No company found for your account.' as const };
  if (mem.role !== 'admin') return { supabase, error: 'Only admins can manage the team.' as const };
  const co = mem.companies as unknown as { name: string } | { name: string }[] | null;
  const companyName = (Array.isArray(co) ? co[0]?.name : co?.name) ?? 'your company';
  return { supabase, mem: { ...mem, companyName } };
}

function friendly(message: string): string {
  // Database messages are written for people already; just capitalise and end with a full stop.
  const m = message.replace(/^ERROR:\s*/i, '').trim();
  return m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.');
}

export async function inviteMember(emailInput: string, roleInput: string): Promise<InviteResult> {
  const em = validateEmail(String(emailInput ?? ''));
  if (!em.ok) return em;
  if (!isInviteRole(roleInput)) return { ok: false, error: 'Choose a role.' };
  try {
    const ctx = await me();
    if (!('mem' in ctx) || !ctx.mem) return { ok: false, error: ctx.error ?? 'Not allowed.' };
    const { data: token, error } = await ctx.supabase.rpc('create_invite', {
      p_company_id: ctx.mem.company_id,
      p_email: em.value,
      p_role: roleInput,
    });
    if (error || typeof token !== 'string') return { ok: false, error: friendly(error?.message ?? 'Could not create the invite.') };
    const link = `${await appUrl({ sameAsRequest: true })}/invite/${token}`;
    const mail = buildInviteEmail({ companyName: ctx.mem.companyName, inviterEmail: ctx.mem.email, role: roleInput, link });
    const sent = await sendEmail({ to: em.value, ...mail });
    revalidatePath(PATH);
    return { ok: true, link, emailed: sent.ok, email: em.value };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}

export async function revokeInvite(inviteId: string): Promise<ActionResult> {
  try {
    const ctx = await me();
    if (!('mem' in ctx) || !ctx.mem) return { ok: false, error: ctx.error ?? 'Not allowed.' };
    const { error } = await ctx.supabase.rpc('revoke_invite', { p_invite_id: String(inviteId) });
    if (error) return { ok: false, error: friendly(error.message) };
    revalidatePath(PATH);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}

export async function changeRole(memberId: string, roleInput: string): Promise<ActionResult> {
  if (!isInviteRole(roleInput)) return { ok: false, error: 'Choose a role.' };
  try {
    const ctx = await me();
    if (!('mem' in ctx) || !ctx.mem) return { ok: false, error: ctx.error ?? 'Not allowed.' };
    const { data, error } = await ctx.supabase
      .from('members')
      .update({ role: roleInput })
      .eq('id', String(memberId))
      .eq('company_id', ctx.mem.company_id)
      .select('id');
    if (error) {
      if (/at least one admin/i.test(error.message)) return { ok: false, error: 'Your company needs at least one admin. Make someone else an admin first.' };
      return { ok: false, error: 'Could not change the role. Please try again.' };
    }
    if (!data?.length) return { ok: false, error: 'That person is no longer in your team. Refresh the page.' };
    revalidatePath(PATH);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}

export async function removeMember(memberId: string): Promise<ActionResult> {
  try {
    const ctx = await me();
    if (!('mem' in ctx) || !ctx.mem) return { ok: false, error: ctx.error ?? 'Not allowed.' };
    const { data, error } = await ctx.supabase
      .from('members')
      .delete()
      .eq('id', String(memberId))
      .eq('company_id', ctx.mem.company_id)
      .select('id');
    if (error) {
      if (/at least one admin/i.test(error.message)) return { ok: false, error: 'Your company needs at least one admin. Make someone else an admin first.' };
      return { ok: false, error: 'Could not remove this person. Please try again.' };
    }
    if (!data?.length) return { ok: false, error: 'That person is no longer in your team. Refresh the page.' };
    revalidatePath(PATH);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not reach the server. Please try again.' };
  }
}
