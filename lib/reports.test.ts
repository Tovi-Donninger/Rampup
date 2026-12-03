import { describe, expect, it } from 'vitest';
import { addDays, buildReport, isOverdue, ownerLabel, type ReportOnboarding, type ReportTask } from './reports';

const task = (over: Partial<ReportTask>): ReportTask => ({
  id: Math.random().toString(36),
  title: 'Task',
  status: 'not_started',
  due_date: null,
  owner_type: 'onboardee',
  owner_member_id: null,
  required: true,
  ...over,
});

const onb = (over: Partial<ReportOnboarding>): ReportOnboarding => ({
  id: Math.random().toString(36),
  person_name: 'Dana Levi',
  role_title: null,
  start_date: '2026-12-01',
  status: 'active',
  completed_at: null,
  manager_member_id: 'm1',
  templates: { name: 'Employee' },
  onboarding_tasks: [],
  ...over,
});

const today = '2026-12-03';

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('isOverdue', () => {
  it('is overdue only when open and due before today', () => {
    expect(isOverdue({ status: 'not_started', due_date: '2026-12-02' }, today)).toBe(true);
    expect(isOverdue({ status: 'not_started', due_date: today }, today)).toBe(false);
    expect(isOverdue({ status: 'done', due_date: '2026-12-01' }, today)).toBe(false);
    expect(isOverdue({ status: 'blocked', due_date: null }, today)).toBe(false);
  });
});

describe('buildReport', () => {
  const late = onb({
    person_name: 'Late',
    onboarding_tasks: [
      task({ status: 'done', due_date: '2026-11-20' }),
      task({ due_date: '2026-11-30', title: 'A' }),
      task({ due_date: '2026-12-01', title: 'B' }),
      task({ due_date: '2026-12-10', title: 'C' }),
    ],
  });
  const fine = onb({ person_name: 'Fine', start_date: '2026-12-10', onboarding_tasks: [task({ due_date: '2026-12-20' })] });
  const empty = onb({ person_name: 'Empty', start_date: '2026-11-01', onboarding_tasks: null });
  const cancelled = onb({ status: 'cancelled', onboarding_tasks: [task({ due_date: '2026-11-01' })] });
  const doneRecent = onb({ status: 'completed', completed_at: '2026-11-20T10:00:00Z' });
  const doneOld = onb({ status: 'completed', completed_at: '2026-10-01T10:00:00Z' });

  const { rows, summary } = buildReport([fine, empty, late, cancelled, doneRecent, doneOld], today);

  it('lists only active onboardings, most overdue first', () => {
    expect(rows.map((r) => r.person_name)).toEqual(['Late', 'Empty', 'Fine']);
  });
  it('computes progress, overdue tasks and the next open task', () => {
    const r = rows[0];
    expect([r.done, r.total, r.pct]).toEqual([1, 4, 25]);
    expect(r.overdue.map((t) => t.title)).toEqual(['A', 'B']);
    expect(r.next?.title).toBe('A');
  });
  it('handles an onboarding with no tasks', () => {
    expect(rows[1]).toMatchObject({ total: 0, pct: 0, next: null });
  });
  it('summarises across the company', () => {
    expect(summary).toEqual({ active: 3, completedLast30: 1, overdueTasks: 2, avgProgress: 8, startingNext14: 1 });
  });
});

describe('ownerLabel', () => {
  const row = { person_name: 'Dana', manager_member_id: 'm1' };
  const names = { m1: 'Tovi', m2: 'Avi' };
  it('names the right person', () => {
    expect(ownerLabel(task({ owner_type: 'onboardee' }), row, names)).toBe('Dana (new person)');
    expect(ownerLabel(task({ owner_type: 'manager' }), row, names)).toBe('Tovi');
    expect(ownerLabel(task({ owner_type: 'manager' }), { ...row, manager_member_id: null }, names)).toBe('Manager (none set)');
    expect(ownerLabel(task({ owner_type: 'specific_member', owner_member_id: 'm2' }), row, names)).toBe('Avi');
  });
});
