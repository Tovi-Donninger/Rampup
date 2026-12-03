-- Team invites: admins invite colleagues by email. The link holds a random token; only its sha256 hash is stored.
-- The invited person must sign in with the same email address to accept.
create table public.company_invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  role public.member_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  foreign key (invited_by, company_id) references public.members (id, company_id) on delete set null (invited_by)
);
create unique index company_invites_pending_email on public.company_invites (company_id, lower(email)) where accepted_at is null;
create index company_invites_invited_by_idx on public.company_invites (invited_by, company_id);

alter table public.company_invites enable row level security;
create policy company_invites_select on public.company_invites for select to authenticated
  using ((select private.is_admin(company_id)));
revoke all on public.company_invites from anon, authenticated;
grant select (id, company_id, email, role, invited_by, created_at, expires_at, accepted_at) on public.company_invites to authenticated;

create function public.create_invite(p_company_id uuid, p_email text, p_role public.member_role)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text;
  v_me uuid;
begin
  if not private.is_admin(p_company_id) then
    raise exception 'only admins can invite people' using errcode = '42501';
  end if;
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'enter a valid email address' using errcode = '22023';
  end if;
  if p_role is null then
    raise exception 'choose a role' using errcode = '22023';
  end if;
  if exists (select 1 from public.members m where m.company_id = p_company_id and lower(m.email) = v_email) then
    raise exception '% is already in your team', v_email using errcode = '23505';
  end if;
  if (select count(*) from public.company_invites i
      where i.company_id = p_company_id and i.accepted_at is null and i.expires_at > now()) >= 50 then
    raise exception 'you have 50 open invites; remove some before sending more' using errcode = '54000';
  end if;

  v_me := private.my_member_id(p_company_id);
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  delete from public.company_invites i
   where i.company_id = p_company_id and lower(i.email) = v_email and i.accepted_at is null;
  insert into public.company_invites (company_id, email, role, token_hash, invited_by)
  values (p_company_id, v_email, p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_me);
  return v_token;
end;
$$;
revoke execute on function public.create_invite(uuid, text, public.member_role) from public, anon;
grant execute on function public.create_invite(uuid, text, public.member_role) to authenticated;

create function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_company uuid;
begin
  select i.company_id into v_company from public.company_invites i where i.id = p_invite_id and i.accepted_at is null;
  if v_company is null or not private.is_admin(v_company) then
    raise exception 'invite not found' using errcode = 'P0002';
  end if;
  delete from public.company_invites where id = p_invite_id;
end;
$$;
revoke execute on function public.revoke_invite(uuid) from public, anon;
grant execute on function public.revoke_invite(uuid) to authenticated;

create function public.invite_info(p_token text)
returns table (company_name text, email text, role public.member_role, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
  select c.name, i.email, i.role,
         case when i.accepted_at is not null then 'accepted'
              when i.expires_at <= now() then 'expired'
              else 'open' end
  from public.company_invites i
  join public.companies c on c.id = i.company_id
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
end;
$$;
revoke execute on function public.invite_info(text) from public;
grant execute on function public.invite_info(text) to anon, authenticated;

create function public.accept_invite(p_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_email text := lower(coalesce((select auth.jwt() ->> 'email'), ''));
  v_inv public.company_invites;
begin
  if v_user is null then
    raise exception 'you must be signed in' using errcode = '28000';
  end if;
  select * into v_inv from public.company_invites i
   where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update;
  if v_inv.id is null then
    raise exception 'this invite link is not valid' using errcode = 'P0002';
  end if;
  if v_inv.accepted_at is not null then
    raise exception 'this invite has already been used' using errcode = '22023';
  end if;
  if v_inv.expires_at <= now() then
    raise exception 'this invite has expired; ask your admin to send a new one' using errcode = '22023';
  end if;
  if lower(v_inv.email) <> v_email then
    raise exception 'this invite is for %; sign in with that email address to accept it', v_inv.email using errcode = '42501';
  end if;
  if exists (select 1 from public.members m where m.company_id = v_inv.company_id and m.user_id = v_user) then
    update public.company_invites set accepted_at = now() where id = v_inv.id;
    return v_inv.company_id;
  end if;
  if (select count(*) from public.members where user_id = v_user) >= 5 then
    raise exception 'you have reached the limit of 5 companies' using errcode = '54000';
  end if;
  insert into public.members (company_id, user_id, email, role) values (v_inv.company_id, v_user, v_inv.email, v_inv.role);
  update public.company_invites set accepted_at = now() where id = v_inv.id;
  return v_inv.company_id;
end;
$$;
revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
