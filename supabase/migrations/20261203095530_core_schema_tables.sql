create schema if not exists private;

create type public.member_role as enum ('admin', 'manager', 'member');
create type public.template_type as enum ('employee', 'contractor', 'client', 'vendor', 'custom');
create type public.task_type as enum ('checkbox', 'form', 'upload', 'acknowledge', 'approval');
create type public.owner_type as enum ('onboardee', 'manager', 'specific_member');
create type public.onboarding_status as enum ('active', 'completed', 'cancelled');
create type public.task_status as enum ('not_started', 'in_progress', 'done', 'blocked');

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function private.sync_task_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' then
    if new.completed_at is null then
      new.completed_at = now();
    end if;
  else
    new.completed_at = null;
    new.approved_at = null;
    new.approved_by_member_id = null;
  end if;
  return new;
end;
$$;

-- Companies
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  logo_url text check (logo_url is null or char_length(logo_url) <= 2000),
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$'),
  country text check (country is null or char_length(country) = 2),
  timezone text not null default 'UTC' check (char_length(timezone) between 1 and 64),
  language text not null default 'en' check (char_length(language) between 2 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Members (a person with a login who belongs to a company)
create table public.members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  full_name text check (full_name is null or char_length(btrim(full_name)) between 1 and 120),
  role public.member_role not null default 'member',
  department text check (department is null or char_length(department) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, user_id),
  unique (id, company_id)
);
create index members_user_id_idx on public.members (user_id);

-- Templates
create table public.templates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  type public.template_type not null default 'employee',
  description text check (description is null or char_length(description) <= 2000),
  archived_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (created_by, company_id) references public.members (id, company_id) on delete set null (created_by)
);
create index templates_company_idx on public.templates (company_id, archived_at);

create table public.template_phases (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  template_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (template_id, company_id) references public.templates (id, company_id) on delete cascade
);
create index template_phases_template_idx on public.template_phases (template_id, position);

create table public.template_tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  template_id uuid not null,
  phase_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  instructions text check (instructions is null or char_length(instructions) <= 5000),
  task_type public.task_type not null default 'checkbox',
  owner_type public.owner_type not null default 'onboardee',
  owner_member_id uuid,
  due_offset_days integer not null default 0 check (due_offset_days between -365 and 365),
  required boolean not null default true,
  position integer not null default 0 check (position >= 0),
  form_schema jsonb not null default '[]'::jsonb check (jsonb_typeof(form_schema) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (template_id, company_id) references public.templates (id, company_id) on delete cascade,
  foreign key (phase_id, company_id) references public.template_phases (id, company_id) on delete cascade,
  foreign key (owner_member_id, company_id) references public.members (id, company_id) on delete set null (owner_member_id)
);
create index template_tasks_template_idx on public.template_tasks (template_id, position);
create index template_tasks_phase_idx on public.template_tasks (phase_id);
create index template_tasks_owner_idx on public.template_tasks (owner_member_id);

-- Onboardings (one person going through one template)
create table public.onboardings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  template_id uuid,
  person_name text not null check (char_length(btrim(person_name)) between 1 and 120),
  person_email text not null check (person_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(person_email) <= 254),
  role_title text check (role_title is null or char_length(role_title) <= 120),
  department text check (department is null or char_length(department) <= 120),
  manager_member_id uuid,
  start_date date not null check (start_date between date '2000-01-01' and date '2100-01-01'),
  location text check (location is null or char_length(location) <= 120),
  employment_type text check (employment_type is null or char_length(employment_type) <= 60),
  status public.onboarding_status not null default 'active',
  custom_fields jsonb not null default '{}'::jsonb check (jsonb_typeof(custom_fields) = 'object'),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (id, company_id),
  foreign key (template_id, company_id) references public.templates (id, company_id) on delete set null (template_id),
  foreign key (manager_member_id, company_id) references public.members (id, company_id) on delete set null (manager_member_id),
  foreign key (created_by, company_id) references public.members (id, company_id) on delete set null (created_by)
);
create index onboardings_company_status_idx on public.onboardings (company_id, status, start_date);
create index onboardings_manager_idx on public.onboardings (manager_member_id);
create unique index onboardings_one_active_per_person_template
  on public.onboardings (company_id, lower(person_email), template_id)
  where status = 'active';

-- Task copies for a specific onboarding (so editing a template never changes onboardings in progress)
create table public.onboarding_tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  onboarding_id uuid not null,
  template_task_id uuid,
  phase_name text not null check (char_length(btrim(phase_name)) between 1 and 120),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  instructions text check (instructions is null or char_length(instructions) <= 5000),
  task_type public.task_type not null default 'checkbox',
  owner_type public.owner_type not null default 'onboardee',
  owner_member_id uuid,
  due_date date,
  required boolean not null default true,
  position integer not null default 0 check (position >= 0),
  status public.task_status not null default 'not_started',
  response jsonb check (response is null or jsonb_typeof(response) in ('object', 'array')),
  completed_at timestamptz,
  completed_by_member_id uuid,
  approved_by_member_id uuid,
  approved_at timestamptz,
  last_reminder_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (onboarding_id, company_id) references public.onboardings (id, company_id) on delete cascade,
  foreign key (template_task_id, company_id) references public.template_tasks (id, company_id) on delete set null (template_task_id),
  foreign key (owner_member_id, company_id) references public.members (id, company_id) on delete set null (owner_member_id),
  foreign key (completed_by_member_id, company_id) references public.members (id, company_id) on delete set null (completed_by_member_id),
  foreign key (approved_by_member_id, company_id) references public.members (id, company_id) on delete set null (approved_by_member_id),
  check ((status = 'done') = (completed_at is not null))
);
create index onboarding_tasks_onboarding_idx on public.onboarding_tasks (company_id, onboarding_id, position);
create index onboarding_tasks_due_idx on public.onboarding_tasks (company_id, status, due_date);
create index onboarding_tasks_owner_idx on public.onboarding_tasks (owner_member_id, status);

-- Uploaded documents (metadata; the file itself lives in Supabase Storage)
create table public.onboarding_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  onboarding_id uuid not null,
  onboarding_task_id uuid,
  storage_path text not null unique check (char_length(storage_path) <= 1024),
  file_name text not null check (char_length(btrim(file_name)) between 1 and 255),
  mime_type text not null check (char_length(mime_type) <= 255),
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_by_member_id uuid,
  uploaded_by_onboardee boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, company_id),
  foreign key (onboarding_id, company_id) references public.onboardings (id, company_id) on delete cascade,
  foreign key (onboarding_task_id, company_id) references public.onboarding_tasks (id, company_id) on delete cascade,
  foreign key (uploaded_by_member_id, company_id) references public.members (id, company_id) on delete set null (uploaded_by_member_id)
);
create index onboarding_files_onboarding_idx on public.onboarding_files (company_id, onboarding_id);
create index onboarding_files_task_idx on public.onboarding_files (onboarding_task_id);

-- Magic links for the new person (token is stored only as a hash; used server-side only)
create table public.onboarding_portal_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  onboarding_id uuid not null,
  token_hash text not null unique check (char_length(token_hash) = 64),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (onboarding_id, company_id) references public.onboardings (id, company_id) on delete cascade
);
create index onboarding_portal_links_onboarding_idx on public.onboarding_portal_links (onboarding_id);

-- Triggers
create trigger companies_updated_at before update on public.companies for each row execute function private.set_updated_at();
create trigger members_updated_at before update on public.members for each row execute function private.set_updated_at();
create trigger templates_updated_at before update on public.templates for each row execute function private.set_updated_at();
create trigger template_phases_updated_at before update on public.template_phases for each row execute function private.set_updated_at();
create trigger template_tasks_updated_at before update on public.template_tasks for each row execute function private.set_updated_at();
create trigger onboardings_updated_at before update on public.onboardings for each row execute function private.set_updated_at();
create trigger onboarding_tasks_updated_at before update on public.onboarding_tasks for each row execute function private.set_updated_at();
create trigger onboarding_tasks_sync_completion before insert or update on public.onboarding_tasks for each row execute function private.sync_task_completion();

-- Safe by default: RLS on everywhere, nothing readable until a policy allows it
alter table public.companies enable row level security;
alter table public.members enable row level security;
alter table public.templates enable row level security;
alter table public.template_phases enable row level security;
alter table public.template_tasks enable row level security;
alter table public.onboardings enable row level security;
alter table public.onboarding_tasks enable row level security;
alter table public.onboarding_files enable row level security;
alter table public.onboarding_portal_links enable row level security;

-- Anonymous (not logged in) visitors get no table access at all
revoke all on all tables in schema public from anon;
-- Portal links are handled only by the server with the service key
revoke all on public.onboarding_portal_links from authenticated;
