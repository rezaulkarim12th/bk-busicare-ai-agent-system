import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('SEO Growth workspace is integrated and workspace-scoped',async()=>{const p=await readFile(new URL('../src/auth-portal.js',import.meta.url),'utf8');const m=await readFile(new URL('../src/seo-workspace.js',import.meta.url),'utf8');assert.match(p,/mountSeoWorkspace/);assert.match(p,/bk-seo-workspace/);assert.match(m,/from\('seo_pages'\)/);assert.match(m,/workspace_id:workspaceId/);assert.match(m,/data-seo-status/);assert.match(m,/data-seo-delete/);});
test('SEO migration applies RLS and role policies',async()=>{const m=await readFile(new URL('../supabase/migrations/20261202150000_seo_growth_workspace.sql',import.meta.url),'utf8');assert.match(m,/enable row level security/);assert.match(m,/private\.is_workspace_member/);assert.match(m,/private\.has_workspace_role/);assert.match(m,/private\.guard_tenant_record_identity/);});
