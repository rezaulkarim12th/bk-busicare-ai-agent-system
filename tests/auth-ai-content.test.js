import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('authenticated portal exposes the AI Content Studio and invokes the protected function', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /AI Content Studio/);
  assert.match(source, /id="ai-content-form"/);
  assert.match(source, /supabase\.functions\.invoke\('ai-content'/);
  assert.match(source, /workspace_id: activeId/);
  assert.match(source, /save-ai-draft/);
  assert.match(source, /status: 'Draft'/);
  assert.match(source, /activeRole==='viewer'/);
  assert.doesNotMatch(source, /functions\.invoke\(['\"](?:publish|send-message)/i);
});

test('AI endpoint enforces workspace membership and role server-side', async () => {
  const source = await readFile(new URL('../supabase/functions/ai-content/index.ts', import.meta.url), 'utf8');
  assert.match(source, /workspace_id/);
  assert.match(source, /from\("workspace_members"\)/);
  assert.match(source, /!\["owner", "admin", "member", "editor"\]\.includes\(membership\.role\)/);
  assert.match(source, /membership with content-generation permission/i);
  assert.match(source, /readLimitedBody/);
});

test('workspace and team endpoints reject oversized or non-object JSON bodies', async () => {
  for (const path of ['../supabase/functions/create-workspace/index.ts', '../supabase/functions/manage-workspace-member/index.ts']) {
    const source = await readFile(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /MAX_BODY_BYTES = 12_000/);
    assert.match(source, /readJsonObject/);
    assert.match(source, /Request too large/);
    assert.match(source, /Invalid JSON object/);
  }
});

test('AI endpoint parses standard Bearer authorization headers and joins prompt/output lines', async () => {
  const source = await readFile(new URL('../supabase/functions/ai-content/index.ts', import.meta.url), 'utf8');
  assert.ok(source.includes(String.raw`match(/^Bearer\s+(.+)$/i)`));
  assert.ok(source.includes(String.raw`.join("\n")`));
  const bearerPattern = /^Bearer\s+(.+)$/i;
  assert.equal('Bearer eyJhbGciOiJIUzI1NiJ9'.match(bearerPattern)?.[1], 'eyJhbGciOiJIUzI1NiJ9');
  assert.equal('Bearer'.match(bearerPattern), null);
});

test('AI Content Studio saves and restores unfinished form drafts per workspace', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.ok(source.includes('sessionStorage.setItem(key'));
  assert.ok(source.includes('sessionStorage.getItem(key'));
  assert.ok(source.includes('persistAiFormDraft(root.querySelector(\'#ai-content-form\'))'));
  assert.ok(source.includes("currentAiForm.addEventListener('input'"));
  assert.ok(source.includes("currentAiForm.addEventListener('change'"));
  assert.ok(source.includes('bkbusicare-ai-form-v1:'));
  assert.ok(source.includes('sessionStorage.removeItem(draftKey)'));
});


test('repository AI function source matches the deployed provider fallback and reservation lifecycle', async () => {
  const source = await readFile(new URL('../supabase/functions/ai-content/index.ts', import.meta.url), 'utf8');
  assert.match(source, /GEMINI_API_KEY/);
  assert.match(source, /OPENAI_API_KEY/);
  assert.ok(source.indexOf('if (openaiApiKey)') < source.indexOf('if (geminiApiKey)'), 'OpenAI must be attempted before the Gemini fallback');
  assert.match(source, /reserve_ai_content_generation_v2/);
  assert.match(source, /release_ai_content_generation_reservation/);
  assert.match(source, /generationSucceeded/);
  assert.match(source, /published: false/);
  assert.doesNotMatch(source, /functions\.invoke\(['"](?:publish|send-message)/i);
});

test('clean-install migrations include service-role-only AI quota reservation and release RPCs', async () => {
  const migration = await readFile(new URL('../supabase/migrations/20261130042307_ai_content_usage_reservations.sql', import.meta.url), 'utf8');
  assert.match(migration, /reserve_ai_content_generation_v2/);
  assert.match(migration, /release_ai_content_generation_reservation/);
  assert.match(migration, /revoke all on function public\.reserve_ai_content_generation_v2\(uuid\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.reserve_ai_content_generation_v2\(uuid\) to service_role/i);
  assert.match(migration, /set search_path = ''/i);
});
