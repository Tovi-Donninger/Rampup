-- Day 5: completion date bookkeeping and the daily reminder list.

-- ---------- completed_at is set by the database, not the browser ----------
create function private.sync_onboarding_completion()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    new.completed_at := now();
  elsif new.status <> 'completed' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger onboardings_sync_completion
  before update of status on public.onboardings
  for each row execute function private.sync_onboarding_completion();

-- ---------- Reminders ----------
-- Open tasks in active onboardings that are due by tomorrow (company time) and were not reminded
-- in the last 3 days, with who should get the email. Only the server (service role) may call this.
-- The new person is only emailed while they have a working portal link, since that is how they act.
create function public.reminder_candidates()
returns table (
  task_id uuid,
  task_title text,
  due_date date,
  company_today date,
  recipient_email text,
  recipient_name text,
  recipient_kind text,
  person_name text,
  onboarding_id uuid,
  company_name text
)
language sql stable security definer set search_path = ''
as $$
  with base as (
    select t.*, o.person_name as o_person_name, o.person_email, o.manager_member_id,
           c.name as c_name, (now() at time zone coalesce(c.timezone, 'UTC'))::date as c_today
    from public.onboarding_tasks t
    join public.onboardings o on o.id = t.onboarding_id and o.company_id = t.company_id
    join public.companies c on c.id = o.company_id
    where o.status = 'active'
      and c.deleted_at is null
      and t.status <> 'done'
      and t.due_date is not null
      and (t.last_reminder_at is null or t.last_reminder_at < now() - interval '3 days')
  )
  select b.id, b.title, b.due_date, b.c_today,
         case when b.owner_type = 'onboardee' then b.person_email else m.email end,
         case when b.owner_type = 'onboardee' then b.o_person_name else coalesce(m.full_name, m.email) end,
         case when b.owner_type = 'onboardee' then 'onboardee' else 'member' end,
         b.o_person_name, b.onboarding_id, b.c_name
  from base b
  left join public.members m
    on m.company_id = b.company_id
   and m.id = case when b.owner_type = 'manager' then b.manager_member_id
                   when b.owner_type = 'specific_member' then b.owner_member_id end
  where b.due_date <= b.c_today + 1
    and (
      (b.owner_type <> 'onboardee' and m.id is not null)
      or (b.owner_type = 'onboardee' and exists (
            select 1 from public.onboarding_portal_links l
            where l.onboarding_id = b.onboarding_id and l.revoked_at is null and l.expires_at > now()))
    )
  order by 5, b.due_date
$$;

revoke all on function public.reminder_candidates() from public, anon, authenticated;
grant execute on function public.reminder_candidates() to service_role;

-- Records that reminders went out, so the same task is not emailed again for 3 days.
create function public.mark_reminded(p_task_ids uuid[])
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.onboarding_tasks set last_reminder_at = now() where id = any(p_task_ids);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.mark_reminded(uuid[]) from public, anon, authenticated;
grant execute on function public.mark_reminded(uuid[]) to service_role;
