-- Day 4: magic-link portal for the new person, plus a fix to start_onboarding.
--
-- The portal does not use the service key. Instead, these security-definer functions are the
-- only way in: each one checks the link token's hash, expiry and revocation, and only touches
-- the tasks of that one onboarding that belong to the new person. The raw token is never stored.

-- ---------- Fix: keep the assigned person when copying "specific member" tasks ----------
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
    (company_id, onboarding_id, template_task_id, phase_name, title, instructions, task_type, owner_type,
     owner_member_id, due_date, required, position)
  select v_company, v_onb, tt.id, ph.name, tt.title, tt.instructions, tt.task_type, tt.owner_type,
         case when tt.owner_type = 'specific_member' then tt.owner_member_id end,
         p_start_date + tt.due_offset_days, tt.required, ph.position * 1000 + tt.position
  from public.template_tasks tt
  join public.template_phases ph on ph.id = tt.phase_id
  where tt.template_id = p_template_id;

  return v_onb;
end;
$fn$;

revoke all on function public.start_onboarding(uuid, text, text, date, text, uuid) from public, anon;
grant execute on function public.start_onboarding(uuid, text, text, date, text, uuid) to authenticated;

-- ---------- Portal helpers ----------
create function private.hash_portal_token(p_token text)
returns text
language sql immutable set search_path = ''
as $$
  select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- Returns the onboarding id for a valid, unexpired, unrevoked link of an active onboarding; raises otherwise.
create function private.portal_onboarding(p_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_onb uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'This link is not valid. Ask your contact for a new one.' using errcode = '28000';
  end if;
  select l.onboarding_id into v_onb
  from public.onboarding_portal_links l
  join public.onboardings o on o.id = l.onboarding_id and o.company_id = l.company_id
  where l.token_hash = private.hash_portal_token(p_token)
    and l.revoked_at is null
    and l.expires_at > now()
    and o.status = 'active';
  if v_onb is null then
    raise exception 'This link has expired or was turned off. Ask your contact for a new one.' using errcode = '28000';
  end if;
  return v_onb;
end;
$$;

revoke execute on function private.hash_portal_token(text) from public, anon, authenticated;
revoke execute on function private.portal_onboarding(text) from public, anon, authenticated;

-- ---------- For managers and admins ----------
-- Creates a new link (turning off any older ones) and returns the raw token. It is shown once and never stored.
create function public.create_portal_link(p_onboarding_id uuid, p_days integer default 90)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid;
  v_status public.onboarding_status;
  v_token text;
  v_expires timestamptz;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_days is null or p_days < 1 or p_days > 365 then raise exception 'A link can last 1 to 365 days'; end if;
  select o.company_id, o.status into v_company, v_status from public.onboardings o where o.id = p_onboarding_id;
  if v_company is null or not private.is_manager_or_admin(v_company) then
    raise exception 'Only managers and admins can share a portal link';
  end if;
  if v_status <> 'active' then raise exception 'This onboarding is not active'; end if;

  update public.onboarding_portal_links set revoked_at = now()
  where onboarding_id = p_onboarding_id and revoked_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := now() + make_interval(days => p_days);
  insert into public.onboarding_portal_links (company_id, onboarding_id, token_hash, expires_at)
  values (v_company, p_onboarding_id, private.hash_portal_token(v_token), v_expires);

  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;

create function public.revoke_portal_links(p_onboarding_id uuid)
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select o.company_id into v_company from public.onboardings o where o.id = p_onboarding_id;
  if v_company is null or not private.is_manager_or_admin(v_company) then
    raise exception 'Only managers and admins can turn off a portal link';
  end if;
  update public.onboarding_portal_links set revoked_at = now()
  where onboarding_id = p_onboarding_id and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Whether a working link exists (never returns the token itself).
create function public.portal_link_status(p_onboarding_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_company uuid;
  v_row record;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select o.company_id into v_company from public.onboardings o where o.id = p_onboarding_id;
  if v_company is null or not private.is_manager_or_admin(v_company) then
    raise exception 'Only managers and admins can see portal links';
  end if;
  select l.expires_at, l.last_used_at into v_row
  from public.onboarding_portal_links l
  where l.onboarding_id = p_onboarding_id and l.revoked_at is null and l.expires_at > now()
  order by l.created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('expires_at', v_row.expires_at, 'last_used_at', v_row.last_used_at);
end;
$$;

revoke all on function public.create_portal_link(uuid, integer) from public, anon;
revoke all on function public.revoke_portal_links(uuid) from public, anon;
revoke all on function public.portal_link_status(uuid) from public, anon;
grant execute on function public.create_portal_link(uuid, integer) to authenticated;
grant execute on function public.revoke_portal_links(uuid) to authenticated;
grant execute on function public.portal_link_status(uuid) to authenticated;

-- ---------- For the new person (no login: the link is the key) ----------
create function public.portal_get(p_token text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_onb uuid := private.portal_onboarding(p_token);
  v_result jsonb;
begin
  update public.onboarding_portal_links set last_used_at = now()
  where token_hash = private.hash_portal_token(p_token);

  select jsonb_build_object(
    'person_name', o.person_name,
    'role_title', o.role_title,
    'start_date', o.start_date,
    'company_name', c.name,
    'company_timezone', c.timezone,
    'tasks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'phase_name', t.phase_name, 'title', t.title, 'instructions', t.instructions,
        'task_type', t.task_type, 'due_date', t.due_date, 'required', t.required,
        'status', t.status, 'answer', t.response ->> 'answer'
      ) order by t.position)
      from public.onboarding_tasks t
      where t.onboarding_id = o.id and t.company_id = o.company_id and t.owner_type = 'onboardee'
    ), '[]'::jsonb)
  ) into v_result
  from public.onboardings o
  join public.companies c on c.id = o.company_id
  where o.id = v_onb;

  return v_result;
end;
$$;

-- Marks one of the new person's own tasks done or not done. Form tasks need a written answer.
create function public.portal_set_task(p_token text, p_task_id uuid, p_done boolean, p_answer text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_onb uuid := private.portal_onboarding(p_token);
  v_type public.task_type;
  v_answer text := nullif(btrim(coalesce(p_answer, '')), '');
begin
  select t.task_type into v_type
  from public.onboarding_tasks t
  where t.id = p_task_id and t.onboarding_id = v_onb and t.owner_type = 'onboardee';
  if v_type is null then raise exception 'Task not found'; end if;
  if v_type not in ('checkbox', 'acknowledge', 'form') then
    raise exception 'This task is completed by your contact';
  end if;
  if v_type = 'form' and coalesce(p_done, false) then
    if v_answer is null then raise exception 'Please write your answer first'; end if;
    if length(v_answer) > 5000 then raise exception 'Your answer is too long (5000 characters at most)'; end if;
  end if;

  update public.onboarding_tasks
  set status = case when coalesce(p_done, false) then 'done'::public.task_status else 'not_started'::public.task_status end,
      response = case when v_type = 'form' and coalesce(p_done, false) then jsonb_build_object('answer', v_answer) else response end
  where id = p_task_id;
end;
$$;

revoke all on function public.portal_get(text) from public;
revoke all on function public.portal_set_task(text, uuid, boolean, text) from public;
grant execute on function public.portal_get(text) to anon, authenticated;
grant execute on function public.portal_set_task(text, uuid, boolean, text) to anon, authenticated;
