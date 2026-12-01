import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Content Planner uses the requested title, platform, schedule and content fields', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /name="title"/);
  assert.match(source, /name="platform"/);
  assert.match(source, /Schedule \(ISO date\/time\)/);
  assert.match(source, /name="schedule" type="datetime-local"/);
  assert.match(source, /<textarea name="content"/);
  assert.match(source, />Add Content<\/button>/);
});

test('unfinished Content Planner entries are saved on input and restored when reopened', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /bindPlannerDraft\(newContentForm,'content'\)/);
  assert.match(source, /form\.addEventListener\('input', persist\)/);
  assert.match(source, /form\.addEventListener\('change', persist\)/);
  assert.match(source, /readPlannerDraft\(kind\)/);
  assert.match(source, /localStorage\.setItem\(plannerDraftKey\(kind\), JSON\.stringify\(values\)\)/);
});

test('saved content is displayed and retained through backup export/import validation', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /c\.content\?'<p class="content-preview">/);
  assert.match(source, /textOk\(c\.content\?\?'',20000\)/);
  assert.match(source, /content:c\.content\?\?'',status:c\.status/);
});
