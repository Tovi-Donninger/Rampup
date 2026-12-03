create or replace function public.seed_starter_templates(p_company_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_data jsonb := $j$[
  {"name":"New employee onboarding","type":"employee","description":"A complete first-90-days plan for a new hire.","phases":[
    {"name":"Before day one","tasks":[
      ["Sign your employment contract","acknowledge","onboardee",-7,"Read and confirm the signed contract."],
      ["Send personal and bank details","form","onboardee",-5,"Needed for payroll and legal records."],
      ["Upload ID document","upload","onboardee",-5,"A clear photo or scan of your ID."],
      ["Prepare laptop, accounts and access","checkbox","manager",-2,"Email, chat, and the tools the role needs."]]},
    {"name":"First week","tasks":[
      ["Meet your team and buddy","checkbox","manager",1,null],
      ["Read the company handbook and policies","acknowledge","onboardee",3,null],
      ["Set up your tools and accounts","checkbox","onboardee",3,null],
      ["Agree first-month goals with your manager","checkbox","manager",5,null]]},
    {"name":"First 30 days","tasks":[
      ["Complete required training","checkbox","onboardee",20,null],
      ["30-day check-in with your manager","checkbox","manager",30,null]]},
    {"name":"First 90 days","tasks":[
      ["Share feedback on your onboarding","form","onboardee",60,"What worked, and what was missing?"],
      ["90-day review","approval","manager",90,null]]}]},
  {"name":"Contractor onboarding","type":"contractor","description":"Get an external contractor set up quickly and compliantly.","phases":[
    {"name":"Paperwork","tasks":[
      ["Sign the contractor agreement","acknowledge","onboardee",-3,null],
      ["Send invoicing and tax details","form","onboardee",-3,null],
      ["Upload ID or company registration","upload","onboardee",-3,null]]},
    {"name":"Access and kickoff","tasks":[
      ["Grant access to required tools","checkbox","manager",-1,null],
      ["Confirm the scope of work and deliverables","acknowledge","onboardee",0,null],
      ["Kickoff call","checkbox","manager",1,null]]},
    {"name":"Wrap-up","tasks":[
      ["Approve first deliverable","approval","manager",14,null]]}]},
  {"name":"Client onboarding","type":"client","description":"Take a new client from signed deal to a successful kickoff.","phases":[
    {"name":"Welcome","tasks":[
      ["Send welcome message and introductions","checkbox","manager",0,null],
      ["Share your key contacts and goals","form","onboardee",2,"Who is involved and what does success look like?"],
      ["Upload brand assets or source material","upload","onboardee",3,null]]},
    {"name":"Setup","tasks":[
      ["Confirm the project plan and timeline","acknowledge","onboardee",5,null],
      ["Set up the client account and access","checkbox","manager",5,null],
      ["Kickoff meeting","checkbox","manager",7,null]]},
    {"name":"First results","tasks":[
      ["First milestone review","approval","manager",30,null],
      ["Share feedback on the onboarding experience","form","onboardee",30,null]]}]},
  {"name":"Vendor onboarding","type":"vendor","description":"Collect documents and approvals before working with a new vendor.","phases":[
    {"name":"Documents","tasks":[
      ["Complete the vendor details form","form","onboardee",0,"Company, contacts, payment details."],
      ["Upload tax and registration documents","upload","onboardee",3,null],
      ["Upload proof of insurance or certifications","upload","onboardee",5,null]]},
    {"name":"Approval","tasks":[
      ["Accept the terms and code of conduct","acknowledge","onboardee",5,null],
      ["Internal review of vendor documents","checkbox","manager",7,null],
      ["Approve the vendor","approval","manager",10,null]]},
    {"name":"Activation","tasks":[
      ["Add the vendor to the payment system","checkbox","manager",12,null]]}]},
  {"name":"Remote employee onboarding","type":"employee","description":"Onboarding for a new hire who works remotely.","phases":[
    {"name":"Before day one","tasks":[
      ["Sign your employment contract","acknowledge","onboardee",-7,null],
      ["Send personal and bank details","form","onboardee",-5,null],
      ["Ship equipment to the new hire","checkbox","manager",-5,null],
      ["Confirm your home setup and time zone","form","onboardee",-3,null]]},
    {"name":"First week","tasks":[
      ["Welcome call with your manager","checkbox","manager",1,null],
      ["Join team channels and meet your buddy","checkbox","onboardee",1,null],
      ["Read the remote work guidelines","acknowledge","onboardee",3,null]]},
    {"name":"First 30 days","tasks":[
      ["Complete required training","checkbox","onboardee",20,null],
      ["30-day check-in","checkbox","manager",30,null]]}]}
  ]$j$::jsonb;
  v_tpl jsonb; v_ph jsonb; v_t jsonb;
  v_tpl_id uuid; v_ph_id uuid;
  v_i int; v_j int; v_k int;
  v_count int := 0;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not private.is_admin(p_company_id) then raise exception 'Only admins can add templates'; end if;
  if exists (select 1 from public.templates where company_id = p_company_id) then return 0; end if;

  v_i := 0;
  for v_tpl in select * from jsonb_array_elements(v_data) loop
    insert into public.templates (company_id, name, type, description)
    values (p_company_id, v_tpl->>'name', (v_tpl->>'type')::public.template_type, v_tpl->>'description')
    returning id into v_tpl_id;
    v_count := v_count + 1;
    v_j := 0;
    for v_ph in select * from jsonb_array_elements(v_tpl->'phases') loop
      insert into public.template_phases (company_id, template_id, name, position)
      values (p_company_id, v_tpl_id, v_ph->>'name', v_j)
      returning id into v_ph_id;
      v_k := 0;
      for v_t in select * from jsonb_array_elements(v_ph->'tasks') loop
        insert into public.template_tasks (company_id, template_id, phase_id, title, instructions, task_type, owner_type, due_offset_days, position)
        values (p_company_id, v_tpl_id, v_ph_id, v_t->>0, nullif(v_t->>4, ''),
                (v_t->>1)::public.task_type, (v_t->>2)::public.owner_type, (v_t->>3)::int, v_k);
        v_k := v_k + 1;
      end loop;
      v_j := v_j + 1;
    end loop;
    v_i := v_i + 1;
  end loop;
  return v_count;
end;
$fn$;

revoke all on function public.seed_starter_templates(uuid) from public, anon;
grant execute on function public.seed_starter_templates(uuid) to authenticated;
