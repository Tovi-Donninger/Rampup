import { describe, expect, it } from 'vitest';
import { groupByDue, isMyTask, type MyTask } from './my-tasks';

const base = (over: Partial<MyTask>): MyTask => ({
  id: 't',
  title: 'Task',
  task_type: 'checkbox',
  owner_type: 'manager',
  owner_member_id: null,
  due_date: null,
  status: 'not_started',
  onboardings: { id: 'o', person_name: 'Dana', status: 'active', manager_member_id: 'me' },
  ...over,
});

describe('isMyTask', () => {
  it('includes manager tasks of onboardings I manage', () => {
    expect(isMyTask(base({}), 'me')).toBe(true);
    expect(isMyTask(base({}), 'someone-else')).toBe(false);
  });
  it('includes tasks assigned to me by name', () => {
    expect(isMyTask(base({ owner_type: 'specific_member', owner_member_id: 'me' }), 'me')).toBe(true);
  });
  it("excludes the new person's own tasks", () => {
    expect(isMyTask(base({ owner_type: 'onboardee' }), 'me')).toBe(false);
  });
});

describe('groupByDue', () => {
  it('sorts tasks into overdue, today, upcoming and undated', () => {
    const g = groupByDue(
      [{ due_date: '2026-12-01' }, { due_date: '2026-12-03' }, { due_date: '2026-12-09' }, { due_date: null }],
      '2026-12-03',
    );
    expect(g.map((x) => x.tasks.length)).toEqual([1, 1, 1, 1]);
  });
});
