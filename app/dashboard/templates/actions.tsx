'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export function SeedButton({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    setError(null);
    setBusy(true);
    try {
      const { error: err } = await createClient().rpc('seed_starter_templates', { p_company_id: companyId });
      if (err) setError(err.message);
      else router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" disabled={busy} onClick={onClick}>{busy ? 'Adding...' : 'Add the 5 starter templates'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}

const TYPES = ['employee', 'contractor', 'client', 'vendor', 'custom'];

export function NewTemplate({ companyId }: { companyId: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [type, setType] = useState('employee');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const n = name.trim();
    if (n.length < 1 || n.length > 120) return setError('Template name must be 1 to 120 characters.');
    setBusy(true);
    try {
      const { data, error: err } = await createClient()
        .from('templates')
        .insert({ company_id: companyId, name: n, type })
        .select('id')
        .single();
      if (err || !data) setError(err?.message ?? 'Could not create the template.');
      else router.push(`/dashboard/templates/${data.id}`);
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card new-tpl" style={{ marginTop: 24, maxWidth: 520 }} onSubmit={onSubmit} noValidate>
      <strong>Create a template from scratch</strong>
      <label htmlFor="tname">Name</label>
      <input id="tname" value={name} onChange={(e) => setName(e.target.value)} />
      <label htmlFor="ttype">Type</label>
      <select id="ttype" value={type} onChange={(e) => setType(e.target.value)}>
        {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
      </select>
      <button type="submit" disabled={busy}>{busy ? 'Creating...' : 'Create template'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
