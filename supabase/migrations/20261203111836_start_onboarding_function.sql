create or replace function public.start_onboarding(
  p_template_id uuid,
  p_person_name text,
  p_person_email text,
  p_start_date date,
  p_role_title text default null,
  p_manager_member_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  v_company uuid;
  v_archived timestamptz;
  v_me uuid;
  v_manager uuid;
  v_onb uuid;
  v_name text := btrim(coalesce(p_person_name, ''));
  v_email text := lower(btrim(coalesce(p_person_email, '')));
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if length(v_name) < 1 or length(v_name) > 120 then raise exception 'Name must be 1 to 120 characters'; end if;
  if length(v_email) > 254 or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then raise exception 'Enter a valid email address'; end if;
  if p_start_date is null or p_start_date < date '2000-01-01' or p_start_date > date '2100-01-01' then
    raise exception 'Enter a valid start date';
  end if;
  if p_role_title is not null and length(btrim(p_role_title)) > 120 then raise exception 'Role title is too long'; end if;

  select t.company_id, t.archived_at into v_company, v_archived from public.templates t where t.id = p_template_id;
  if v_company is null then raise exception 'Template not found'; end if;
  if v_archived is not null then raise exception 'This template is archived'; end if;
  if not private.is_manager_or_admin(v_company) then raise exception 'Only managers and admins can start onboardings'; end if;

  select m.id into v_me from public.members m where m.company_id = v_company and m.user_id = auth.uid();
  v_manager := coalesce(p_manager_member_id, v_me);

  begin
    insert into public.onboardings (company_id, template_id, person_name, person_email, role_title, manager_member_id, start_date, created_by)
    values (v_company, p_template_id, v_name, v_email, nullif(btrim(coalesce(p_role_title, '')), ''), v_manager, p_start_date, v_me)
    returning id into v_onb;
  exception when unique_violation then
    raise exception 'An onboarding for % from this template is already in progress', v_email;
  end;

  insert into public.onboarding_tasks
    (company_id, onboarding_id, template_task_id, phase_name, title, instructions, task_type, owner_type, due_date, required, position)
  select v_company, v_onb, tt.id, ph.name, tt.title, tt.instructions, tt.task_type, tt.owner_type,
         p_start_date + tt.due_offset_days, tt.required, ph.position * 1000 + tt.position
  from public.template_tasks tt
  join public.template_phases ph on ph.id = tt.phase_id
  where tt.template_id = p_template_id;

  return v_onb;
end;
$fn$;

revoke all on function public.start_onboarding(uuid, text, text, date, text, uuid) from public, anon;
grant execute on function public.start_onboarding(uuid, text, text, date, text, uuid) to authenticated;
