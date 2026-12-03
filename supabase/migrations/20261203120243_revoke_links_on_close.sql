-- When an onboarding is cancelled or completed, its portal links are turned off for good,
-- so reopening it later never brings an old link back to life (a new link must be created).
create function private.revoke_links_when_closed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'active' and old.status = 'active' then
    update public.onboarding_portal_links set revoked_at = now()
    where onboarding_id = new.id and revoked_at is null;
  end if;
  return new;
end;
$$;

revoke execute on function private.revoke_links_when_closed() from public, anon, authenticated;

create trigger onboardings_revoke_links_when_closed
  after update of status on public.onboardings
  for each row execute function private.revoke_links_when_closed();

-- Turn off links of onboardings that are already closed.
update public.onboarding_portal_links l set revoked_at = now()
from public.onboardings o
where o.id = l.onboarding_id and o.status <> 'active' and l.revoked_at is null;
