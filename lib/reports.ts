export type ReportTask = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  owner_type: string;
  owner_member_id: string | null;
  required: boolean;
};

export type ReportOnboarding = {
  id: string;
  person_name: string;
  role_title: string | null;
  start_date: string;
  status: string;
  completed_at: string | null;
  manager_member_id: string | null;
  templates: { name: string } | { name: string }[] | null;
  onboarding_tasks: ReportTask[] | null;
};

export type OnboardingRow = {
  id: string;
  person_name: string;
  role_title: string | null;
  template: string;
  start_date: string;
  manager_member_id: string | null;
  total: number;
  done: number;
  pct: number;
  overdue: ReportTask[];
  next: ReportTask | null;
};

export type ReportSummary = {
  active: number;
  completedLast30: number;
  overdueTasks: number;
  avgProgress: number;
  startingNext14: number;
};

export function isOverdue(t: { status: string; due_date: string | null }, today: string): boolean {
  return t.status !== 'done' && t.due_date !== null && t.due_date < today;
}

/** YYYY-MM-DD plus n days (calendar arithmetic, timezone-free). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function onboardingRow(o: ReportOnboarding, today: string): OnboardingRow {
  const tasks = o.onboarding_tasks ?? [];
  const done = tasks.filter((t) => t.status === 'done').length;
  const open = tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => (a.due_date ?? '9999-12-31').localeCompare(b.due_date ?? '9999-12-31'));
  const tpl = Array.isArray(o.templates) ? o.templates[0] : o.templates;
  return {
    id: o.id,
    person_name: o.person_name,
    role_title: o.role_title,
    template: tpl?.name ?? 'Template removed',
    start_date: o.start_date,
    manager_member_id: o.manager_member_id,
    total: tasks.length,
    done,
    pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    overdue: open.filter((t) => isOverdue(t, today)),
    next: open[0] ?? null,
  };
}

/** Active onboardings, most overdue first, then earliest start date. */
export function buildReport(onboardings: ReportOnboarding[], today: string) {
  const rows = onboardings
    .filter((o) => o.status === 'active')
    .map((o) => onboardingRow(o, today))
    .sort((a, b) => b.overdue.length - a.overdue.length || a.start_date.localeCompare(b.start_date));

  const since = addDays(today, -30);
  const summary: ReportSummary = {
    active: rows.length,
    completedLast30: onboardings.filter((o) => o.status === 'completed' && o.completed_at !== null && o.completed_at.slice(0, 10) >= since).length,
    overdueTasks: rows.reduce((n, r) => n + r.overdue.length, 0),
    avgProgress: rows.length ? Math.round(rows.reduce((n, r) => n + r.pct, 0) / rows.length) : 0,
    startingNext14: rows.filter((r) => r.start_date >= today && r.start_date <= addDays(today, 14)).length,
  };
  return { rows, summary };
}

/** Who is responsible for an overdue task, in plain words. */
export function ownerLabel(t: ReportTask, row: { person_name: string; manager_member_id: string | null }, names: Record<string, string>): string {
  if (t.owner_type === 'onboardee') return `${row.person_name} (new person)`;
  if (t.owner_type === 'manager') return row.manager_member_id ? names[row.manager_member_id] ?? 'Manager' : 'Manager (none set)';
  return t.owner_member_id ? names[t.owner_member_id] ?? 'Assigned person' : 'Assigned person (removed)';
}
