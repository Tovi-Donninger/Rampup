'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { validateEmail } from '@/lib/validation';

type Tpl = { id: string; name: string; type: string };
type Mgr = { id: string; label: string };

export default function StartForm({
  templates,
  managers,
  defaultManagerId,
  defaultStartDate,
}: {
  templates: Tpl[];
  managers: Mgr[];
  defaultManagerId: string;
  defaultStartDate: string;
}) {
  const router = useRouter();
  const [templateId, setTemplateId] = useState(templates[0].id);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [managerId, setManagerId] = useState(defaultManagerId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim();
    if (n.length < 1 || n.length > 120) return setError("Enter the person's name (up to 120 characters).");
    const em = validateEmail(email);
    if (!em.ok) return setError(em.error);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return setError('Choose a start date.');
    if (role.trim().length > 120) return setError('Role title must be at most 120 characters.');

    setBusy(true);
    try {
      const { data, error: err } = await createClient().rpc('start_onboarding', {
        p_template_id: templateId,
        p_person_name: n,
        p_person_email: em.value,
        p_start_date: startDate,
        p_role_title: role.trim() || null,
        p_manager_member_id: managerId,
      });
      if (err) return setError(err.message);
      router.push(`/dashboard/onboardings/${data}`);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} noValidate>
      <label htmlFor="tpl">Template</label>
      <select id="tpl" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
        {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
      <label htmlFor="pname">Name</label>
      <input id="pname" value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="pemail">Email</label>
      <input id="pemail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="prole">Role (optional)</label>
      <input id="prole" value={role} onChange={(e) => setRole(e.target.value)} />
      <label htmlFor="pstart">Start date</label>
      <input id="pstart" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      <label htmlFor="pmgr">Manager</label>
      <select id="pmgr" value={managerId} onChange={(e) => setManagerId(e.target.value)}>
        {managers.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
      </select>
      <button type="submit" disabled={busy}>{busy ? 'Starting...' : 'Start onboarding'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
