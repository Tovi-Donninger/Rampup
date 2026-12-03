-- The completion date is always controlled by the database: set when an onboarding becomes completed,
-- kept unchanged while it stays completed, and cleared otherwise, whatever the browser sends.
create or replace function private.sync_onboarding_completion()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'completed' then
    if old.status is distinct from 'completed' then
      new.completed_at := now();
    else
      new.completed_at := old.completed_at;
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;

drop trigger onboardings_sync_completion on public.onboardings;
create trigger onboardings_sync_completion
  before update on public.onboardings
  for each row execute function private.sync_onboarding_completion();
