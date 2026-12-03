-- Company email sender settings and customer email domains.

-- 1. Sender name and reply-to address (admins edit these directly; companies_update already limits to admins).
alter table public.companies
  add column email_sender_name text,
  add column email_reply_to text,
  add constraint companies_email_sender_name_check
    check (email_sender_name is null or (char_length(email_sender_name) between 1 and 60 and email_sender_name !~ '[<>"\r\n]')),
  add constraint companies_email_reply_to_check
    check (email_reply_to is null or (char_length(email_reply_to) <= 254 and email_reply_to ~ '^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$'));

-- 2. One sending domain per company, and one company per domain.
-- Only the server (service role) writes here, after checking the user is an admin and talking to Resend,
-- so a company can never mark its own domain as verified.
create table public.company_email_domains (
  company_id uuid primary key references public.companies(id) on delete cascade,
  domain text not null unique
    check (char_length(domain) <= 253 and domain = lower(domain) and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$'),
  resend_domain_id text not null unique,
  status text not null default 'not_started',
  records jsonb not null default '[]'::jsonb,
  from_local_part text not null default 'onboarding'
    check (from_local_part ~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?$' and from_local_part !~ '\.\.'),
  created_at timestamptz not null default now(),
  checked_at timestamptz,
  verified_at timestamptz
);

alter table public.company_email_domains enable row level security;
revoke all on public.company_email_domains from anon, authenticated;
grant select on public.company_email_domains to authenticated;
grant all on public.company_email_domains to service_role;

create policy company_email_domains_select on public.company_email_domains
  for select to authenticated
  using ((select private.is_admin(company_id)));

-- 3. Reminder list now also says which company and which sender to use.
drop function public.reminder_candidates();
create function public.reminder_candidates()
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
           case when d.status = 'verified' then d.from_local_part || '@' || d.domain end as c_from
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
