-- Billing: each company's plan (kept in sync with Polar by the server), plan limits enforced in the database.

-- 1. One billing row per company. No row = Free. Members can read their own company's row;
--    only the server (service role) writes it, after asking Polar, so nobody can give themselves a plan.
create table public.company_billing (
  company_id uuid primary key references public.companies(id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'starter', 'team', 'business')),
  status text not null default 'none',
  polar_customer_id text,
  polar_subscription_id text,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  synced_at timestamptz not null default now()
);
alter table public.company_billing enable row level security;
revoke all on public.company_billing from anon, authenticated;
grant select on public.company_billing to authenticated;
grant all on public.company_billing to service_role;
create policy company_billing_select on public.company_billing
  for select to authenticated using ((select private.is_member(company_id)));

-- 2. Server-only settings (e.g. the Polar webhook signing secret). No policies: only the service role can use it.
create table public.billing_config (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.billing_config enable row level security;
revoke all on public.billing_config from anon, authenticated;
grant all on public.billing_config to service_role;

-- 3. Plan rules. Keep in step with lib/plans.ts.
create or replace function private.effective_plan(p_company_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select b.plan from public.company_billing b
      where b.company_id = p_company_id and b.status in ('active', 'trialing', 'past_due')),
    'free')
$$;

-- null = unlimited
create or replace function private.plan_active_limit(p_plan text) returns integer
language sql immutable set search_path = '' as $$
  select case p_plan when 'starter' then 10 when 'team' then 40 when 'business' then null else 2 end
$$;

create or replace function private.plan_allows_custom_domain(p_plan text) returns boolean
language sql immutable set search_path = '' as $$
  select p_plan in ('team', 'business')
$$;

-- 4. Enforce the active-onboarding limit when an onboarding starts or is reopened.
create or replace function private.enforce_active_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  v_plan := private.effective_plan(new.company_id);
  v_limit := private.plan_active_limit(v_plan);
  if v_limit is null then
    return new;
  end if;
  -- Serialise concurrent starts for the same company so two at once can't both slip under the limit.
  perform pg_advisory_xact_lock(hashtextextended(new.company_id::text, 0));
  select count(*) into v_count from public.onboardings o
   where o.company_id = new.company_id and o.status = 'active' and o.id <> new.id;
  if v_count >= v_limit then
    raise exception 'Your % plan allows % active onboardings at a time, and you have %. Complete or cancel one, or upgrade your plan on the Billing page.',
      initcap(v_plan), v_limit, v_count
      using errcode = 'P0001', hint = 'plan_limit';
  end if;
  return new;
end;
$$;

create trigger onboardings_plan_limit
  before insert or update of status on public.onboardings
  for each row execute function private.enforce_active_limit();

-- 5. What the app shows: plan, limit and current usage for a company the caller belongs to.
create or replace function public.plan_usage(p_company_id uuid)
returns table (plan text, active_limit integer, active_count integer, custom_domain boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_plan text;
begin
  if not private.is_member(p_company_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_plan := private.effective_plan(p_company_id);
  return query select v_plan, private.plan_active_limit(v_plan),
    (select count(*)::integer from public.onboardings o where o.company_id = p_company_id and o.status = 'active'),
    private.plan_allows_custom_domain(v_plan);
end;
$$;
revoke all on function public.plan_usage(uuid) from public, anon;
grant execute on function public.plan_usage(uuid) to authenticated, service_role;

-- 6. Reminders use a company's own domain only while its plan includes custom domains.
create or replace function public.reminder_candidates()
returns table (
  task_id uuid, task_title text, due_date date, company_today date,
  recipient_email text, recipient_name text, recipient_kind text,
  person_name text, onboarding_id uuid, company_name text,
  company_id uuid, sender_name text, reply_to text, from_email text
)
language sql stable security definer set search_path = ''
as $$
  with base as (
    select t.*, o.person_name as o_person_name, o.person_email, o.manager_member_id,
           c.name as c_name, c.email_sender_name, c.email_reply_to,
           (now() at time zone coalesce(c.timezone, 'UTC'))::date as c_today,
           case when d.status = 'verified' and private.plan_allows_custom_domain(private.effective_plan(c.id))
                then d.from_local_part || '@' || d.domain end as c_from
    from public.onboarding_tasks t
    join public.onboardings o on o.id = t.onboarding_id and o.company_id = t.company_id
    join public.companies c on c.id = o.company_id
    left join public.company_email_domains d on d.company_id = c.id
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
         b.o_person_name, b.onboarding_id, b.c_name,
         b.company_id, b.email_sender_name, b.email_reply_to, b.c_from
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
