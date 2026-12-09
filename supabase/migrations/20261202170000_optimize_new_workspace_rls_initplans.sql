-- Avoid per-row re-evaluation of role and identity helper calls in new workspace insert policies.
-- This is a policy-only performance change; role boundaries and tenant checks remain unchanged.

drop policy if exists "contributors can create projects" on public.projects;
create policy "contributors can create projects"
on public.projects for insert to authenticated
with check (
  (select private.has_workspace_role(workspace_id, array['owner','admin','member']))
  and created_by = (select auth.uid())
);

drop policy if exists "contributors can create project tasks" on public.project_tasks;
create policy "contributors can create project tasks"
on public.project_tasks for insert to authenticated
with check (
  (select private.has_workspace_role(workspace_id, array['owner','admin','member']))
  and created_by = (select auth.uid())
  and exists (
    select 1 from public.projects p
    where p.id = project_id and p.workspace_id = project_tasks.workspace_id
  )
);

drop policy if exists "contributors can create seo pages" on public.seo_pages;
create policy "contributors can create seo pages"
on public.seo_pages for insert to authenticated
with check (
  (select private.has_workspace_role(workspace_id, array['owner','admin','member']))
  and created_by = (select auth.uid())
);
