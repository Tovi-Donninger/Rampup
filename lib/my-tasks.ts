export type MyTask = {
  id: string;
  title: string;
  task_type: string;
  owner_type: string;
  owner_member_id: string | null;
  due_date: string | null;
  status: string;
  onboardings: OnbRef | OnbRef[];
};
type OnbRef = { id: string; person_name: string; status: string; manager_member_id: string | null };

/** A task is "mine" if it is assigned to me, or it is a manager task and I manage that onboarding. */
export function isMyTask(t: MyTask, memberId: string): boolean {
  const onb = Array.isArray(t.onboardings) ? t.onboardings[0] : t.onboardings;
  if (t.owner_member_id === memberId) return true;
  return t.owner_type === 'manager' && onb?.manager_member_id === memberId;
}

/** Splits tasks into overdue / due today / upcoming / no due date. Dates are YYYY-MM-DD. */
export function groupByDue<T extends { due_date: string | null }>(tasks: T[], today: string) {
  return [
    { key: 'overdue', label: 'Overdue', tasks: tasks.filter((t) => t.due_date !== null && t.due_date < today) },
    { key: 'today', label: 'Due today', tasks: tasks.filter((t) => t.due_date === today) },
    { key: 'upcoming', label: 'Coming up', tasks: tasks.filter((t) => t.due_date !== null && t.due_date > today) },
    { key: 'none', label: 'No due date', tasks: tasks.filter((t) => t.due_date === null) },
  ];
}
