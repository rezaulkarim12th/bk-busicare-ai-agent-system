-- Workspace-scoped Projects and Tasks module.
-- Safe to apply as a new migration; does not modify existing production data.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  status text not null default 'Planning' check (status in ('Planning','Active','On hold','Completed','Cancelled')),
  priority text not null default 'Normal' check (priority in ('Low','Normal','High','Urgent')),
  start_date date,
  due_date date,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_id_workspace_unique unique (id, workspace_id),
  constraint projects_date_order check (start_date is null or due_date is null or due_date >= start_date)
);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  workspace_id uuid not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  status text not null default 'To do' check (status in ('To do','In progress','Blocked','Done')),
  priority text not null default 'Normal' check (priority in ('Low','Normal','High','Urgent')),
  due_date date,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_tasks_project_workspace_fk
    foreign key (project_id, workspace_id)
    references public.projects(id, workspace_id) on delete cascade
);

create index if not exists projects_workspace_status_idx
  on public.projects(workspace_id, status, updated_at desc);
create index if not exists project_tasks_workspace_project_idx
  on public.project_tasks(workspace_id, project_id, status);

revoke all on table public.projects, public.project_tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.projects, public.project_tasks to authenticated;

alter table public.projects enable row level security;
alter table public.project_tasks enable row level security;

drop policy if exists "workspace members can view projects" on public.projects;
create policy "workspace members can view projects"
on public.projects for select to authenticated
using (private.is_workspace_member(workspace_id));

drop policy if exists "contributors can create projects" on public.projects;
create policy "contributors can create projects"
on public.projects for insert to authenticated
with check (
  private.has_workspace_role(workspace_id, array['owner','admin','member'])
  and created_by = auth.uid()
);

drop policy if exists "contributors can update projects" on public.projects;
create policy "contributors can update projects"
on public.projects for update to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin','member']))
with check (private.has_workspace_role(workspace_id, array['owner','admin','member']));

drop policy if exists "admins can delete projects" on public.projects;
create policy "admins can delete projects"
on public.projects for delete to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin']));

drop policy if exists "workspace members can view project tasks" on public.project_tasks;
create policy "workspace members can view project tasks"
on public.project_tasks for select to authenticated
using (private.is_workspace_member(workspace_id));

drop policy if exists "contributors can create project tasks" on public.project_tasks;
create policy "contributors can create project tasks"
on public.project_tasks for insert to authenticated
with check (
  private.has_workspace_role(workspace_id, array['owner','admin','member'])
  and created_by = auth.uid()
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.workspace_id = project_tasks.workspace_id
  )
);

drop policy if exists "contributors can update project tasks" on public.project_tasks;
create policy "contributors can update project tasks"
on public.project_tasks for update to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin','member']))
with check (
  private.has_workspace_role(workspace_id, array['owner','admin','member'])
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.workspace_id = project_tasks.workspace_id
  )
);

drop policy if exists "admins can delete project tasks" on public.project_tasks;
create policy "admins can delete project tasks"
on public.project_tasks for delete to authenticated
using (private.has_workspace_role(workspace_id, array['owner','admin']));

drop trigger if exists projects_guard_identity on public.projects;
create trigger projects_guard_identity
before update on public.projects
for each row execute function private.guard_tenant_record_identity();

drop trigger if exists project_tasks_guard_identity on public.project_tasks;
create trigger project_tasks_guard_identity
before update on public.project_tasks
for each row execute function private.guard_tenant_record_identity();
