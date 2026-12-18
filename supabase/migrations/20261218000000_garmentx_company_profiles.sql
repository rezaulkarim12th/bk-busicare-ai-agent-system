-- GarmentX One company profile and verification foundation.
-- Apply to the isolated TEST project only after reviewing the migration.
-- Existing workspaces and memberships are reused; no second identity model is created.

create table if not exists public.company_profiles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  legal_name text not null check (char_length(trim(legal_name)) between 2 and 180),
  display_name text not null check (char_length(trim(display_name)) between 2 and 120),
  country_code char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  business_type text not null check (business_type in (
    'garment_factory','manufacturer','buying_house','brand_retailer',
    'exporter','supplier','service_provider','other'
  )),
  business_email text not null check (
    char_length(business_email) <= 254 and position('@' in business_email) > 1 and position('.' in split_part(business_email, '@', 2)) > 1
  ),
  contact_name text not null check (char_length(trim(contact_name)) between 2 and 120),
  preferred_language text not null default 'en' check (preferred_language in ('en','bn')),
  business_address text not null default '' check (char_length(business_address) <= 500),
  website_url text not null default '' check (char_length(website_url) <= 500),
  public_description text not null default '' check (char_length(public_description) <= 3000),
  business_phone text not null default '' check (char_length(business_phone) <= 40),
  capability_tags text[] not null default '{}'::text[],
  export_markets text[] not null default '{}'::text[],
  verification_status text not null default 'not_submitted'
    check (verification_status in ('not_submitted','pending','verified','rejected')),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists company_profiles_country_type_idx
  on public.company_profiles(country_code, business_type);

create table if not exists public.company_verification_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_profile_id uuid not null references public.company_profiles(id) on delete cascade,
  submitted_by uuid not null default auth.uid() references auth.users(id),
  status text not null default 'pending'
    check (status in ('pending','verified','rejected')),
  evidence_object_paths text[] not null default '{}'::text[],
  applicant_note text not null default '' check (char_length(applicant_note) <= 2000),
  reviewer_user_id uuid references auth.users(id),
  reviewer_note text not null default '' check (char_length(reviewer_note) <= 2000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (status = 'pending' and reviewer_user_id is null and reviewed_at is null)
    or (status in ('verified','rejected') and reviewer_user_id is not null and reviewed_at is not null)
  )
);

create unique index if not exists company_verification_one_pending_idx
  on public.company_verification_requests(workspace_id) where status = 'pending';
create index if not exists company_verification_workspace_created_idx
  on public.company_verification_requests(workspace_id, created_at desc);

alter table public.company_profiles enable row level security;
alter table public.company_verification_requests enable row level security;

revoke all on table public.company_profiles, public.company_verification_requests
  from public, anon, authenticated;

grant select on table public.company_profiles to authenticated;
grant insert (
  workspace_id, legal_name, display_name, country_code, business_type,
  business_email, contact_name, preferred_language, business_address,
  website_url, public_description, business_phone, capability_tags, export_markets
) on public.company_profiles to authenticated;
grant update (
  legal_name, display_name, country_code, business_type, business_email,
  contact_name, preferred_language, business_address, website_url,
  public_description, business_phone, capability_tags, export_markets
) on public.company_profiles to authenticated;

grant select, insert on table public.company_verification_requests to authenticated;

drop policy if exists "workspace members can view company profiles" on public.company_profiles;
create policy "workspace members can view company profiles"
on public.company_profiles for select to authenticated
using (private.is_workspace_member(workspace_id));

drop policy if exists "workspace admins can create company profiles" on public.company_profiles;
create policy "workspace admins can create company profiles"
on public.company_profiles for insert to authenticated
with check (
  private.has_workspace_role(workspace_id, array['owner','admin'])
  and created_by = auth.uid()
  and verification_status = 'not_submitted'
);

drop policy if exists "workspace admins can update company profiles" on public.company_profiles;
create policy "workspace admins can update company profiles"
on public.company_profiles for update to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin']))
with check (private.has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists "workspace admins can view verification requests" on public.company_verification_requests;
create policy "workspace admins can view verification requests"
on public.company_verification_requests for select to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists "workspace admins can submit verification requests" on public.company_verification_requests;
create policy "workspace admins can submit verification requests"
on public.company_verification_requests for insert to authenticated
with check (
  private.has_workspace_role(workspace_id, array['owner','admin'])
  and submitted_by = auth.uid()
  and status = 'pending'
  and reviewer_user_id is null
  and reviewed_at is null
  and exists (
    select 1 from public.company_profiles p
    where p.id = company_profile_id
      and p.workspace_id = company_verification_requests.workspace_id
      and p.verification_status in ('not_submitted','rejected')
  )
);

-- Workspace admins may edit descriptive fields, never verification state or tenant identity.
create or replace function private.guard_company_profile_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Security-definer RPCs run with their trusted owner role and may transition status.
  if current_user in ('postgres', 'service_role') then
    new.updated_at := now();
    return new;
  end if;
  if new.id is distinct from old.id
     or new.workspace_id is distinct from old.workspace_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.verification_status is distinct from old.verification_status then
    raise exception 'Company identity and verification status are immutable to workspace users';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function private.guard_company_profile_update() from public, anon, authenticated;
drop trigger if exists company_profiles_guard_update on public.company_profiles;
create trigger company_profiles_guard_update
before update on public.company_profiles
for each row execute function private.guard_company_profile_update();

-- Submission is an RPC so the profile status and request are changed atomically.
create or replace function public.submit_company_verification(
  target_workspace uuid,
  target_note text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  target_profile_id uuid;
  new_request_id uuid;
begin
  if caller_id is null then raise exception 'Authentication required'; end if;
  if not private.has_workspace_role(target_workspace, array['owner','admin']) then
    raise exception 'Workspace owner/admin permission required';
  end if;
  if char_length(coalesce(target_note,'')) > 2000 then raise exception 'Note too long'; end if;

  select id into target_profile_id
  from public.company_profiles
  where workspace_id = target_workspace
    and verification_status in ('not_submitted','rejected')
  for update;

  if target_profile_id is null then raise exception 'Company profile is missing or already under review'; end if;

  insert into public.company_verification_requests(
    workspace_id, company_profile_id, submitted_by, applicant_note
  ) values (
    target_workspace, target_profile_id, caller_id, coalesce(target_note,'')
  ) returning id into new_request_id;

  update public.company_profiles
  set verification_status = 'pending', updated_at = now()
  where id = target_profile_id;

  insert into public.audit_events(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (target_workspace, caller_id, 'company.verification_submitted',
    'company_profile', target_profile_id::text, jsonb_build_object('request_id', new_request_id));

  return new_request_id;
end;
$$;
revoke all on function public.submit_company_verification(uuid, text) from public, anon;
grant execute on function public.submit_company_verification(uuid, text) to authenticated;

-- Reviewer decisions are service-role-only until a separately governed platform-reviewer
-- identity/role is implemented. No end-user can self-verify or write review outcomes.
create or replace function public.review_company_verification(
  target_request uuid,
  target_reviewer uuid,
  decision text,
  decision_note text default ''
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.company_verification_requests%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Service role required'; end if;
  if decision not in ('verified','rejected') then raise exception 'Invalid verification decision'; end if;
  if target_reviewer is null then raise exception 'Reviewer is required'; end if;
  if char_length(coalesce(decision_note,'')) > 2000 then raise exception 'Reviewer note too long'; end if;

  select * into request_row
  from public.company_verification_requests
  where id = target_request and status = 'pending'
  for update;

  if request_row.id is null then raise exception 'Pending verification request not found'; end if;

  update public.company_verification_requests
  set status = decision, reviewer_user_id = target_reviewer,
      reviewer_note = coalesce(decision_note,''), reviewed_at = now(), updated_at = now()
  where id = target_request;

  update public.company_profiles
  set verification_status = decision, updated_at = now()
  where id = request_row.company_profile_id;

  insert into public.audit_events(workspace_id, actor_id, action, entity_type, entity_id, metadata)
  values (request_row.workspace_id, target_reviewer, 'company.verification_' || decision,
    'company_profile', request_row.company_profile_id::text,
    jsonb_build_object('request_id', target_request, 'note', coalesce(decision_note,'')));

  return true;
end;
$$;
revoke all on function public.review_company_verification(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.review_company_verification(uuid, uuid, text, text)
  to service_role;
