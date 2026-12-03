-- Magic-link records are only ever read or written by the server with the service key.
-- This explicit deny-all policy documents that intent for signed-in users.
create policy portal_links_no_client_access on public.onboarding_portal_links
  for all to authenticated
  using (false) with check (false);
