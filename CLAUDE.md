# Rampup - project notes for Claude Code

Rampup is an onboarding tracker SaaS for any company (employees, contractors, clients, vendors).
Owner: Tovi (HR background, based in Israel, timezone Asia/Jerusalem). Explain things in plain, non-technical language and avoid asking the owner to do manual steps; do the work yourself.

## Stack
- Next.js 15 (App Router) + TypeScript, deployed on Vercel (project `rampup`, team `donninger`). Pushing to `main` on GitHub (Tovi-Donninger/Rampup) auto-deploys to https://rampup-donninger.vercel.app
- Supabase (Postgres, Auth, RLS), project id `jtpjeehdmuinuqoajcas`, region eu-central-1
- Env vars (already set on Vercel): NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
- Payments planned: Polar (merchant of record; Stripe is not available in Israel), Paddle as backup
- Never commit secrets. `.env*` is git-ignored.

## Data model
Template -> Phases -> Template tasks. Onboarding = one person going through a template; tasks are copied per onboarding so editing a template never changes onboardings in progress.
Tables: companies, members (roles admin/manager/member), templates, template_phases, template_tasks, onboardings, onboarding_tasks, onboarding_files, onboarding_portal_links.
Task types: checkbox, form, upload, acknowledge, approval. Owners: onboardee, manager, specific_member.
Multi-tenant via composite FKs (id, company_id) and RLS using private helper functions (private.is_member / is_admin / is_manager_or_admin ...). Only admins can write templates. Public RPCs: create_company(p_name, p_country, p_timezone, p_language), seed_starter_templates(p_company_id).
All Supabase migrations are saved in supabase/migrations/ (file names match the versions applied on the live database). When changing the schema, apply the migration with the Supabase MCP and save the same SQL here under the version it was applied as.
Portal (new person, no login): /portal/<token>. Tokens are 64 hex chars, stored only as a sha256 hash. Access goes only through security-definer RPCs that check the token: portal_get, portal_set_task (anon + authenticated); managers use create_portal_link, revoke_portal_links, portal_link_status. No service key is needed.

## Done so far
- Sign up / sign in (email + password), company creation, dashboard, /api/health, validation + vitest tests
- Day 2: /dashboard/templates list, template editor (phases, tasks, types, owners, due offsets), 5 starter templates (employee, contractor, client, vendor, remote employee)
- Day 3: start an onboarding from a template, onboarding task view, cancel/reopen; dates use the company timezone
- Day 4: /dashboard/tasks ("My tasks" for managers, grouped overdue/today/upcoming), portal link on each active onboarding, /portal/<token> for the new person (checkbox, acknowledge, form answers; uploads not yet). Migrations saved in the repo.
- Day 5: /dashboard/reports (managers/admins: summary tiles, progress by person, overdue tasks with who it waits on); "Mark complete" on onboardings (completed_at is set by a DB trigger; closing an onboarding revokes its portal links); daily reminders via Vercel cron (vercel.json, 06:00 UTC) -> /api/cron/reminders, which uses the service-role key server-side with RPCs reminder_candidates / mark_reminded (service_role only; a task is emailed at most once per 3 days; the new person only while they have a working portal link) and sends through Resend; Sentry (@sentry/nextjs pinned 11.14.0, config import from '@sentry/nextjs/config') with no personal data collected and portal tokens scrubbed from every event.
- Day 5 env vars (Vercel): RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY), NEXT_PUBLIC_SENTRY_DSN / SENTRY_DSN, optional SENTRY_AUTH_TOKEN/ORG/PROJECT, optional CRON_SECRET, RESEND_FROM, APP_URL. Without them reminders return 503 "not configured" and Sentry stays off. Set so far (2026-12-03): RESEND_API_KEY (Resend account has no verified domain yet, so it only delivers to the Resend account owner's address) and SUPABASE_SERVICE_ROLE_KEY. Sentry connected 2026-12-03 through the Vercel Marketplace (free Developer plan; it sets NEXT_PUBLIC_SENTRY_DSN, SENTRY_ORG, SENTRY_PROJECT, SENTRY_AUTH_TOKEN for preview and production). Do not run the Sentry wizard: it would overwrite the privacy settings. /api/admin/sentry-test (signed-in admins only) throws a test error containing a fake portal link to check that tracking and token scrubbing work. Env var changes only take effect after a new deploy.
- Email sender settings: /dashboard/settings/email (admins only). companies.email_sender_name / email_reply_to (admins update via RLS). Reminders to new people come from "<sender name> via Rampup" <Rampup address> with reply-to; team emails always from Rampup. Optional own domain: table company_email_domains (one per company, one company per domain; authenticated admins can only SELECT, all writes go through server actions in app/dashboard/settings/email/actions.ts with the service role after an admin check, so nobody can fake "verified"). Domains are created/verified through Resend's domain API (lib/resend-domains.ts), which needs a Full access key: RESEND_FULL_ACCESS_KEY, else RESEND_API_KEY (the current RESEND_API_KEY can manage domains: tested live 2026-12-03 by adding, checking and removing elite-systems-test.com). Only status 'verified' is used for sending; the daily cron refreshes domain status first and falls back to Rampup's sender if the own domain is refused. Unverified claims older than 7 days can be taken over by another company. Plan gating (paid tiers only) not added yet: do it with billing.
- Day 6 billing (Polar, built 2026-12-03): plans in lib/plans.ts and SQL (private.plan_active_limit / plan_allows_custom_domain) must match: Free 2 active onboardings, Starter $19 10, Team $49 40 + own email domain, Business $99 unlimited + domain. Limit enforced by DB trigger onboardings_plan_limit (start and reopen); public.plan_usage(company) for the UI. Polar is the source of truth: company_billing (members read, only service role writes) is filled by syncCompanyBilling (lib/polar.ts) after checkout return, from the webhook /api/webhooks/polar (signature checked; it only says which company, then we re-fetch from Polar), and by the daily cron for lapsed plans. external_customer_id = company id. Products ("Rampup Starter/Team/Business", metadata rampup_plan) and the webhook endpoint are auto-created on first checkout; the webhook secret is stored in table billing_config (service role only). past_due keeps the plan; canceled/none = Free; downgrades never close existing onboardings. Env: POLAR_ACCESS_TOKEN (organization token, created in the Polar dashboard under Settings > Access Tokens; sandbox and production tokens are separate), POLAR_SERVER=production for real money (default sandbox). Without the token the billing page shows plans but says paid plans aren't available yet. Sandbox token set on Vercel 2026-12-03; tested live end to end (checkout with test card, webhook sync, portal, Team unlocks own domain). The project also answers on rampup-two.vercel.app (Vercel's own production domain); sign-in cookies are per address, so checkout/portal return to the address the admin is on, and APP_URL=https://rampup-donninger.vercel.app (production) fixes email links. Test company Elite Systems has a sandbox Team subscription, cancelled 2026-12-03, so it stays Team until 2027-01-03 (Polar cancels at period end; the webhook then moves it to Free). The sandbox webhook endpoint was registered at rampup-two.vercel.app/api/webhooks/polar (works; same app).
- Testing rule: test every piece (all roles, signed-out, and every button) and fix failures before moving to the next day. Use rolled-back SQL transactions with `set local role` + request.jwt.claims to test roles without creating real accounts.
- Known gaps: file uploads (Supabase Storage) not built. The production URL is publicly reachable (portal tested signed-out); Vercel protection only affects preview URLs.

## Next steps (7-day plan)
1. (done) Confirm the latest Vercel build passes.
2. (done) Save Supabase migrations into the repo.
3. (done) Start an onboarding from a template.
4. (done) Task view for managers + magic-link portal for the new hire.
5. (built, see Day 5) Reports (progress, overdue), email reminders (Resend), Sentry.
6. Polar billing, then launch prep. Pricing hypothesis: Free, ~$19, ~$49, ~$99 per month flat per company.
7. Before public launch: buy Rampup's domain, verify it in Resend, set RESEND_FROM (e.g. "Rampup <reminders@thatdomain>"), then test a real custom-domain verification end to end (owner decided not to buy a domain before the product is built and tested).
   Also before public launch: turn off Vercel SSO protection, set Node 22.x (already), set Supabase Auth Site URL (already set to the Vercel URL).

## Working rules
- Run `npm install`, `npm run build` and `npm test` before pushing. Fix errors before committing.
- Validate all inputs and show clear error messages; handle network failures.
- Commit with clear messages and push to main.
