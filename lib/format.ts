// Display helpers shared by pages. Dates are stored as YYYY-MM-DD (company-local calendar days).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-03" -> "Dec 3" (adds the year when it differs from `today`'s year). Unknown input is returned as-is. */
export function fmtDay(day: string | null | undefined, today?: string): string {
  if (!day) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const label = `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}`;
  return today && today.slice(0, 4) !== m[1] ? `${label}, ${m[1]}` : label;
}

/** Up to two initials for an avatar: "Dana Levi" -> "DL", "sam@x.com" -> "S". */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return '?';
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}

export function pct(done: number, total: number): number {
  return total ? Math.round((done / total) * 100) : 0;
}

/** Badge colour and label for an onboarding status. */
export function onboardingBadge(status: string): { cls: string; label: string } {
  switch (status) {
    case 'active':
      return { cls: 'teal', label: 'Active' };
    case 'completed':
      return { cls: 'green', label: 'Completed' };
    case 'cancelled':
      return { cls: '', label: 'Cancelled' };
    default:
      return { cls: '', label: status };
  }
}

/** Badge colour and label for a task status. */
export function taskBadge(status: string): { cls: string; label: string } {
  switch (status) {
    case 'done':
      return { cls: 'green', label: 'Done' };
    case 'in_progress':
      return { cls: 'blue', label: 'In progress' };
    case 'blocked':
      return { cls: 'red', label: 'Blocked' };
    default:
      return { cls: '', label: 'Not started' };
  }
}
