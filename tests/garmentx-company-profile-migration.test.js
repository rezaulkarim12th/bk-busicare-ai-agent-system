import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const migration = await readFile(new URL('../supabase/migrations/20261218000000_garmentx_company_profiles.sql', import.meta.url), 'utf8');
const normalized = migration.replace(/--.*$/gm, '').replace(/\s+/g, ' ').toLowerCase();

test('company profile and verification tables are workspace-scoped and protected by RLS', () => {
  for (const table of ['company_profiles', 'company_verification_requests']) {
    assert.match(normalized, new RegExp('create table if not exists public\\.' + table + '\\b'));
    assert.match(normalized, new RegExp('alter table public\\.' + table + ' enable row level security'));
  }
  assert.match(normalized, /workspace_id uuid not null unique references public\.workspaces\(id\)/);
  assert.match(normalized, /company_profile_id uuid not null references public\.company_profiles\(id\)/);
});

test('verification requests are read-only to browser clients and can only be submitted atomically through the RPC', () => {
  assert.match(normalized, /grant select on table public\.company_verification_requests to authenticated/);
  assert.doesNotMatch(normalized, /grant [^;]*insert[^;]*on table public\.company_verification_requests to authenticated/);
  assert.match(normalized, /drop policy if exists "workspace admins can submit verification requests" on public\.company_verification_requests/);
  assert.doesNotMatch(normalized, /create policy "workspace admins can submit verification requests"/);
  assert.match(normalized, /create or replace function public\.submit_company_verification\([\s\S]*?security definer[\s\S]*?insert into public\.company_verification_requests[\s\S]*?update public\.company_profiles[\s\S]*?insert into public\.audit_events/);
  assert.match(normalized, /revoke all on function public\.submit_company_verification\(uuid, text\) from public, anon, authenticated/);
  assert.match(normalized, /grant execute on function public\.submit_company_verification\(uuid, text\) to authenticated/);
});

test('workspace users cannot change verification status or tenant identity fields', () => {
  assert.match(normalized, /new\.workspace_id is distinct from old\.workspace_id/);
  assert.match(normalized, /new\.verification_status is distinct from old\.verification_status/);
  assert.match(normalized, /company identity and verification status are immutable to workspace users/);
});

test('verification review is restricted to service role and writes an audit event', () => {
  assert.match(normalized, /coalesce\(auth\.role\(\), ''\) <> 'service_role'/);
  assert.match(normalized, /grant execute on function public\.review_company_verification\(uuid, uuid, text, text\) to service_role/);
  assert.match(normalized, /update public\.company_verification_requests[\s\S]*?update public\.company_profiles[\s\S]*?insert into public\.audit_events/);
});

test('verification request history cannot be forged through direct insert policies', () => {
  assert.doesNotMatch(normalized, /create policy[^;]*on public\.company_verification_requests for insert/);
  assert.doesNotMatch(normalized, /grant insert on table public\.company_verification_requests to authenticated/);
});
