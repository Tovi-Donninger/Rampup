-- Indexes that cover the tenant-safe composite foreign keys, so joins and cascading deletes stay fast
create index if not exists onboarding_files_onboarding_fk_idx on public.onboarding_files (onboarding_id, company_id);
create index if not exists onboarding_files_task_fk_idx on public.onboarding_files (onboarding_task_id, company_id);
create index if not exists onboarding_files_uploader_fk_idx on public.onboarding_files (uploaded_by_member_id, company_id);
create index if not exists onboarding_portal_links_onboarding_fk_idx on public.onboarding_portal_links (onboarding_id, company_id);
create index if not exists onboarding_tasks_approved_by_fk_idx on public.onboarding_tasks (approved_by_member_id, company_id);
create index if not exists onboarding_tasks_completed_by_fk_idx on public.onboarding_tasks (completed_by_member_id, company_id);
create index if not exists onboarding_tasks_onboarding_fk_idx on public.onboarding_tasks (onboarding_id, company_id);
create index if not exists onboarding_tasks_owner_fk_idx on public.onboarding_tasks (owner_member_id, company_id);
create index if not exists onboarding_tasks_template_task_fk_idx on public.onboarding_tasks (template_task_id, company_id);
create index if not exists onboardings_created_by_fk_idx on public.onboardings (created_by, company_id);
create index if not exists onboardings_manager_fk_idx on public.onboardings (manager_member_id, company_id);
create index if not exists onboardings_template_fk_idx on public.onboardings (template_id, company_id);
create index if not exists template_phases_template_fk_idx on public.template_phases (template_id, company_id);
create index if not exists template_tasks_owner_fk_idx on public.template_tasks (owner_member_id, company_id);
create index if not exists template_tasks_phase_fk_idx on public.template_tasks (phase_id, company_id);
create index if not exists template_tasks_template_fk_idx on public.template_tasks (template_id, company_id);
create index if not exists templates_created_by_fk_idx on public.templates (created_by, company_id);
