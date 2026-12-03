grant usage on schema private to authenticated, service_role;

-- ---------- Helper functions (run with elevated rights so policies never loop on themselves) ----------
create function private.my_member_id(p_company uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select m.id from public.members m
  where m.company_id = p_company and m.user_id = (select auth.uid())
  limit 1
$$;

create function private.is_member(p_company uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.company_id = p_company and m.user_id = (select auth.uid())
  )
$$;

create function private.is_admin(p_company uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role = 'admin'
  )
$$;

create function private.is_manager_or_admin(p_company uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.company_id = p_company and m.user_id = (select auth.uid()) and m.role in ('admin', 'manager')
  )
$$;

create function private.is_onboarding_manager(p_onboarding uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.onboardings o
    join public.members m on m.company_id = o.company_id and m.user_id = (select auth.uid())
    where o.id = p_onboarding and o.manager_member_id = m.id
  )
$$;

create function private.can_access_task(p_task uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.onboarding_tasks t
    join public.members m on m.company_id = t.company_id and m.user_id = (select auth.uid())
    left join public.onboardings o on o.id = t.onboarding_id and o.company_id = t.company_id
    where t.id = p_task
      and (t.owner_member_id = m.id
           or (t.owner_type = 'manager' and o.manager_member_id = m.id))
  )
$$;

create function private.has_task_in_onboarding(p_onboarding uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.onboarding_tasks t
    where t.onboarding_id = p_onboarding and private.can_access_task(t.id)
  )
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------- Guard triggers ----------
create function private.prevent_company_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.company_id is distinct from old.company_id then
    raise exception 'company_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger members_no_company_change before update on public.members for each row execute function private.prevent_company_change();
create trigger templates_no_company_change before update on public.templates for each row execute function private.prevent_company_change();
create trigger template_phases_no_company_change before update on public.template_phases for each row execute function private.prevent_company_change();
create trigger template_tasks_no_company_change before update on public.template_tasks for each row execute function private.prevent_company_change();
create trigger onboardings_no_company_change before update on public.onboardings for each row execute function private.prevent_company_change();
create trigger onboarding_tasks_no_company_change before update on public.onboarding_tasks for each row execute function private.prevent_company_change();
create trigger onboarding_files_no_company_change before update on public.onboarding_files for each row execute function private.prevent_company_change();

-- A company can never be left without an admin
create function private.protect_last_admin()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    if exists (select 1 from public.companies c where c.id = old.company_id)
       and not exists (
         select 1 from public.members m
         where m.company_id = old.company_id and m.role = 'admin' and m.id <> old.id
       ) then
      raise exception 'a company must keep at least one admin' using errcode = '23514';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger members_protect_last_admin before update or delete on public.members for each row execute function private.protect_last_admin();

-- Completion bookkeeping: who finished a task and when is set by the database, not the browser
create or replace function private.sync_task_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_member uuid;
begin
  if new.status = 'done' then
    if tg_op = 'INSERT' or old.status is distinct from 'done' then
      v_member := private.my_member_id(new.company_id);
      new.completed_at := now();
      new.completed_by_member_id := coalesce(v_member, new.completed_by_member_id);
      if new.task_type = 'approval' then
        new.approved_at := now();
        new.approved_by_member_id := coalesce(v_member, new.approved_by_member_id);
      end if;
    end if;
  else
    new.completed_at := null;
    new.completed_by_member_id := null;
    new.approved_at := null;
    new.approved_by_member_id := null;
  end if;
  return new;
end;
$$;

-- People who only own a task may change its status and answer, nothing else
create function private.guard_onboarding_task_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new; -- server jobs and admin tooling
  end if;
  if not private.is_manager_or_admin(old.company_id) then
    if new.onboarding_id is distinct from old.onboarding_id
       or new.template_task_id is distinct from old.template_task_id
       or new.phase_name is distinct from old.phase_name
       or new.title is distinct from old.title
       or new.instructions is distinct from old.instructions
       or new.task_type is distinct from old.task_type
       or new.owner_type is distinct from old.owner_type
       or new.owner_member_id is distinct from old.owner_member_id
       or new.due_date is distinct from old.due_date
       or new.required is distinct from old.required
       or new.position is distinct from old.position
       or new.last_reminder_at is distinct from old.last_reminder_at then
      raise exception 'you can only change the status and answer of your own tasks' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger onboarding_tasks_zz_guard before update on public.onboarding_tasks for each row execute function private.guard_onboarding_task_update();

-- ---------- Policies ----------
-- companies: members read, admins edit; creation goes through create_company()
create policy companies_select on public.companies for select to authenticated
  using ((select private.is_member(id)) and deleted_at is null);
create policy companies_update on public.companies for update to authenticated
  using ((select private.is_admin(id))) with check ((select private.is_admin(id)));

-- members
create policy members_select on public.members for select to authenticated
  using ((select private.is_member(company_id)));
create policy members_insert on public.members for insert to authenticated
  with check ((select private.is_admin(company_id)));
create policy members_update on public.members for update to authenticated
  using ((select private.is_admin(company_id))) with check ((select private.is_admin(company_id)));
create policy members_delete on public.members for delete to authenticated
  using ((select private.is_admin(company_id)));

-- templates, phases, template tasks: everyone in the company reads, admins write
create policy templates_select on public.templates for select to authenticated
  using ((select private.is_member(company_id)));
create policy templates_insert on public.templates for insert to authenticated
  with check ((select private.is_admin(company_id)));
create policy templates_update on public.templates for update to authenticated
  using ((select private.is_admin(company_id))) with check ((select private.is_admin(company_id)));
create policy templates_delete on public.templates for delete to authenticated
  using ((select private.is_admin(company_id)));

create policy template_phases_select on public.template_phases for select to authenticated
  using ((select private.is_member(company_id)));
create policy template_phases_insert on public.template_phases for insert to authenticated
  with check ((select private.is_admin(company_id)));
create policy template_phases_update on public.template_phases for update to authenticated
  using ((select private.is_admin(company_id))) with check ((select private.is_admin(company_id)));
create policy template_phases_delete on public.template_phases for delete to authenticated
  using ((select private.is_admin(company_id)));

create policy template_tasks_select on public.template_tasks for select to authenticated
  using ((select private.is_member(company_id)));
create policy template_tasks_insert on public.template_tasks for insert to authenticated
  with check ((select private.is_admin(company_id)));
create policy template_tasks_update on public.template_tasks for update to authenticated
  using ((select private.is_admin(company_id))) with check ((select private.is_admin(company_id)));
create policy template_tasks_delete on public.template_tasks for delete to authenticated
  using ((select private.is_admin(company_id)));

-- onboardings: admins and managers see all; others only onboardings where they own a task or are the manager
create policy onboardings_select on public.onboardings for select to authenticated
  using (
    (select private.is_manager_or_admin(company_id))
    or (select private.is_onboarding_manager(id))
    or (select private.has_task_in_onboarding(id))
  );
create policy onboardings_insert on public.onboardings for insert to authenticated
  with check ((select private.is_manager_or_admin(company_id)));
create policy onboardings_update on public.onboardings for update to authenticated
  using ((select private.is_manager_or_admin(company_id))) with check ((select private.is_manager_or_admin(company_id)));
create policy onboardings_delete on public.onboardings for delete to authenticated
  using ((select private.is_admin(company_id)));

-- onboarding tasks
create policy onboarding_tasks_select on public.onboarding_tasks for select to authenticated
  using ((select private.is_manager_or_admin(company_id)) or (select private.can_access_task(id)));
create policy onboarding_tasks_insert on public.onboarding_tasks for insert to authenticated
  with check ((select private.is_manager_or_admin(company_id)));
create policy onboarding_tasks_update on public.onboarding_tasks for update to authenticated
  using ((select private.is_manager_or_admin(company_id)) or (select private.can_access_task(id)))
  with check ((select private.is_manager_or_admin(company_id)) or (select private.can_access_task(id)));
create policy onboarding_tasks_delete on public.onboarding_tasks for delete to authenticated
  using ((select private.is_admin(company_id)));

-- files: managers and admins see all, task owners see files on their own tasks; files are never edited
create policy onboarding_files_select on public.onboarding_files for select to authenticated
  using (
    (select private.is_manager_or_admin(company_id))
    or (onboarding_task_id is not null and (select private.can_access_task(onboarding_task_id)))
  );
create policy onboarding_files_insert on public.onboarding_files for insert to authenticated
  with check (
    (select private.is_manager_or_admin(company_id))
    or (
      onboarding_task_id is not null
      and (select private.can_access_task(onboarding_task_id))
      and uploaded_by_onboardee = false
      and uploaded_by_member_id = (select private.my_member_id(company_id))
    )
  );
create policy onboarding_files_delete on public.onboarding_files for delete to authenticated
  using ((select private.is_manager_or_admin(company_id)));

-- ---------- Create a company (the only way a company is born) ----------
create function public.create_company(
  p_name text,
  p_country text default null,
  p_timezone text default 'UTC',
  p_language text default 'en'
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_email text := (select auth.jwt() ->> 'email');
  v_company uuid;
begin
  if v_user is null then
    raise exception 'you must be signed in' using errcode = '28000';
  end if;
  if v_email is null or btrim(v_email) = '' then
    raise exception 'your account needs an email address' using errcode = '22023';
  end if;
  if (select count(*) from public.members where user_id = v_user) >= 5 then
    raise exception 'you have reached the limit of 5 companies' using errcode = '54000';
  end if;

  insert into public.companies (name, country, timezone, language)
  values (
    btrim(coalesce(p_name, '')),
    upper(nullif(btrim(coalesce(p_country, '')), '')),
    coalesce(nullif(btrim(coalesce(p_timezone, '')), ''), 'UTC'),
    coalesce(nullif(btrim(coalesce(p_language, '')), ''), 'en')
  )
  returning id into v_company;

  insert into public.members (company_id, user_id, email, role)
  values (v_company, v_user, v_email, 'admin');

  return v_company;
end;
$$;

revoke execute on function public.create_company(text, text, text, text) from public, anon;
grant execute on function public.create_company(text, text, text, text) to authenticated;
