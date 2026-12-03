export type Check = { ok: true; value: string } | { ok: false; error: string };

export function validateEmail(input: string): Check {
  const v = input.trim().toLowerCase();
  if (v.length === 0 || v.length > 254) return { ok: false, error: 'Enter a valid email address.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return { ok: false, error: 'Enter a valid email address.' };
  return { ok: true, value: v };
}

export function validatePassword(input: string): Check {
  if (input.length < 8) return { ok: false, error: 'Password must be at least 8 characters.' };
  if (input.length > 72) return { ok: false, error: 'Password must be at most 72 characters.' };
  return { ok: true, value: input };
}

export function validateCompanyName(input: string): Check {
  const v = input.trim();
  if (v.length < 1) return { ok: false, error: 'Enter your company name.' };
  if (v.length > 120) return { ok: false, error: 'Company name must be at most 120 characters.' };
  return { ok: true, value: v };
}
