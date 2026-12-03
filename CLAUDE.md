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
- Known gaps: file uploads (Supabase Storage) not built. The production URL is publicly reachable (portal tested signed-out); Vercel protection only affects preview URLs.

## Next steps (7-day plan)
1. (done) Confirm the latest Vercel build passes.
2. (done) Save Supabase migrations into the repo.
3. (done) Start an onboarding from a template.
4. (done) Task view for managers + magic-link portal for the new hire.
5. Reports (progress, overdue), email reminders (Resend), Sentry.
6. Polar billing, then launch prep. Pricing hypothesis: Free, ~$19, ~$49, ~$99 per month flat per company.
7. Before public launch: turn off Vercel SSO protection, set Node 22.x (already), set Supabase Auth Site URL (already set to the Vercel URL).

## Working rules
- Run `npm install`, `npm run build` and `npm test` before pushing. Fix errors before committing.
- Validate all inputs and show clear error messages; handle network failures.
- Commit with clear messages and push to main.
