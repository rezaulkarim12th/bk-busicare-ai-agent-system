-- Workspace-scoped SEO metadata tracker; manual records only.
create table if not exists public.seo_pages (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 page_url text not null check (char_length(trim(page_url)) between 1 and 2048),
 page_title text not null default '' check (char_length(page_title)<=200),
 meta_title text not null default '' check (char_length(meta_title)<=200),
 meta_description text not null default '' check (char_length(meta_description)<=500),
 focus_keyword text not null default '' check (char_length(focus_keyword)<=160),
 status text not null default 'Needs review' check (status in ('Needs review','Optimized','Monitoring','Blocked')),
 notes text not null default '' check (char_length(notes)<=4000),
 created_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists seo_pages_workspace_status_idx on public.seo_pages(workspace_id,status,updated_at desc);
revoke all on table public.seo_pages from public,anon,authenticated;
grant select,insert,update,delete on table public.seo_pages to authenticated;
alter table public.seo_pages enable row level security;
create policy "workspace members can view seo pages" on public.seo_pages for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "contributors can create seo pages" on public.seo_pages for insert to authenticated with check (private.has_workspace_role(workspace_id,array['owner','admin','member']) and created_by=auth.uid());
create policy "contributors can update seo pages" on public.seo_pages for update to authenticated using (private.has_workspace_role(workspace_id,array['owner','admin','member'])) with check (private.has_workspace_role(workspace_id,array['owner','admin','member']));
create policy "admins can delete seo pages" on public.seo_pages for delete to authenticated using (private.has_workspace_role(workspace_id,array['owner','admin']));
create trigger seo_pages_guard_identity before update on public.seo_pages for each row execute function private.guard_tenant_record_identity();
