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


test('Content Planner cannot manually mark drafts as scheduled, published, or failed', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const start = source.indexOf('  function contentRows() {');
  const end = source.indexOf('\n  function portalView()', start);
  assert.ok(start >= 0 && end > start);
  const rows = source.slice(start, end);
  assert.match(rows, /\['Draft','Needs approval','Approved'\]/);
  assert.doesNotMatch(rows, /editableStatuses\.map\([^)]*['"]Published['"]/);
  assert.match(rows, /Execution status is read-only until a verified publishing integration is enabled/);
});

test('Content Planner edit preserves existing values when any prompt is cancelled and validates updates', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const start = source.indexOf("root.querySelectorAll('[data-action=\"edit-content\"]')");
  const end = source.indexOf('\n    });', start) + 8;
  assert.ok(start >= 0 && end > start);
  const edit = source.slice(start, end);
  assert.match(edit, /if \(platform === null\) return/);
  assert.match(edit, /if \(body === null\) return/);
  assert.match(edit, /\['Facebook','Instagram','TikTok','LinkedIn','YouTube'\]/);
  assert.match(edit, /body\.length > 10000/);
});


test('AI endpoint reports exhausted provider quota without exposing upstream details', async () => {
  const source = await readFile(new URL('../supabase/functions/ai-content/index.ts', import.meta.url), 'utf8');
  assert.match(source, /providerCode === "credit_balance_exhausted"/);
  assert.match(source, /providerType === "insufficient_quota"/);
  assert.match(source, /AI provider quota is exhausted/);
  assert.match(source, /AI provider rate limit reached/);
  assert.doesNotMatch(source, /return json\(\{ error: providerError\.message/);
});


test('Content Planner inserts each post independently and confirms the saved row before refreshing', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const start = source.indexOf("const cf = root.querySelector('#content-form');");
  const end = source.indexOf("\n    root.querySelectorAll('[data-lead-status]')", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /if \(cf\.dataset\.saving === 'true'\) return/);
  assert.match(handler, /\.insert\(payload\)\.select\('id,title,platform,body,scheduled_at,status,created_at,updated_at'\)\.single\(\)/);
  assert.match(handler, /contentItems = \[inserted\.data, \.\.\.contentItems\.filter/);
  assert.match(handler, /Post saved\. Previous posts have been kept\./);
  assert.match(handler, /Your form data has been kept/);
  assert.doesNotMatch(handler, /contentItems\s*=\s*\[inserted\.data\]/);
});


test('Content Planner copies a saved post body without modifying saved records', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const rowsStart = source.indexOf('  function contentRows() {');
  const rowsEnd = source.indexOf('\n  function portalView()', rowsStart);
  assert.ok(rowsStart >= 0 && rowsEnd > rowsStart);
  const rows = source.slice(rowsStart, rowsEnd);
  assert.match(rows, /button\('Copy','copy-content'/);
  const start = source.indexOf("root.querySelectorAll('[data-action=\"copy-content\"]')");
  const end = source.indexOf("root.querySelectorAll('[data-action=\"edit-content\"]')", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /navigator\.clipboard\?\.writeText/);
  assert.match(handler, /document\.execCommand\('copy'\)/);
  assert.match(handler, /Saved posts remain unchanged/);
  assert.doesNotMatch(handler, /supabase\.from\('content_items'\)\.(update|delete)/);
});


test('AI Content Studio confirms saved drafts, prevents duplicate saves, and preserves failed drafts', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const start = source.indexOf("const saveAi = root.querySelector('[data-action=\"save-ai-draft\"]');");
  const end = source.indexOf("\n    const inviteForm", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /saveAi\.dataset\.saving === 'true'/);
  assert.match(handler, /saveAi\.dataset\.saving = 'true'/);
  assert.match(handler, /\.insert\(payload\)\s*\.select\('id,title,platform,body,scheduled_at,status,created_at,updated_at'\)\.single\(\)/);
  assert.match(handler, /if \(!inserted\.data\?\.id\)/);
  assert.match(handler, /contentItems = \[inserted\.data, \.\.\.contentItems\.filter/);
  assert.match(handler, /draft has been kept/i);
  assert.match(handler, /Could not save the AI draft/);
  assert.match(handler, /saveAi\.disabled = false/);
  assert.match(handler, /page = 'Content Planner'/);
});


test('Content Planner preserves unfinished title, platform, schedule, and body while navigating', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /bkbusicare-content-form-v1:/);
  assert.match(source, /function persistContentFormDraft\(form\)/);
  assert.match(source, /function restoreContentFormDraft\(form\)/);
  assert.match(source, /currentContentForm\.addEventListener\('input'/);
  assert.match(source, /currentContentForm\.addEventListener\('change'/);
  assert.match(source, /persistContentFormDraft\(root\.querySelector\('#content-form'\)\)/);
  assert.match(source, /clearContentFormDraft\(\)/);
  assert.match(source, /Unfinished Content Planner draft restored/);
});


test('AI Content Studio explains provider quota errors instead of showing a generic non-2xx message', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /async function aiFunctionErrorMessage\(error\)/);
  assert.match(source, /error\?\.context/);
  assert.match(source, /OPENAI_QUOTA_EXCEEDED/);
  assert.match(source, /OpenAI API usage or credit limit has been reached/);
  assert.match(source, /OPENAI_RATE_LIMITED/);
  assert.match(source, /Wait before trying once more/);
  assert.match(source, /note\(await aiFunctionErrorMessage\(err\), true\)/);
});


test('Content Planner deletion is owner/admin-only, confirmed, duplicate-guarded, and workspace-scoped', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const start = source.indexOf("root.querySelectorAll('[data-action=\"delete-lead\"],[data-action=\"delete-content\"]')");
  const end = source.indexOf("\n    root.querySelectorAll('[data-action=\"edit-lead\"]')", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /!\['owner','admin'\]\.includes\(activeRole\)/);
  assert.match(handler, /if \(!confirm\('Permanently delete this record\?'\)\) return/);
  assert.match(handler, /b\.dataset\.deleting === 'true'/);
  assert.match(handler, /\.eq\('id', recordId\)/);
  assert.match(handler, /\.eq\('workspace_id', activeId\)/);
  assert.match(handler, /\.select\('id'\)\s*\.single\(\)/);
  assert.match(handler, /if \(!deleted\.data\?\.id\)/);
  assert.match(handler, /Other workspace records have been kept/);
});
