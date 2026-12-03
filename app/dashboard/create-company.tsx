'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { validateCompanyName } from '@/lib/validation';

export default function CreateCompany() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const v = validateCompanyName(name);
    if (!v.ok) return setError(v.error);
    setBusy(true);
    try {
      const supabase = createClient();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const { error: err } = await supabase.rpc('create_company', {
        p_name: v.value,
        p_country: null,
        p_timezone: tz,
        p_language: 'en',
      });
      if (err) return setError(err.message);
      router.refresh();
    } catch {
      setError('Could not reach the server. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} noValidate>
      <label htmlFor="company">Company name</label>
      <input id="company" value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" disabled={busy}>{busy ? 'Creating...' : 'Create company'}</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
