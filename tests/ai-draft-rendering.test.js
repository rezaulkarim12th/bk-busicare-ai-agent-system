import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('AI Content Studio renders formatted draft preview instead of raw Markdown textarea', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /function renderAiDraft\(text\)/);
  assert.match(source, /replace\(\/\\\*\\\*\(\.\+\?\)\\\*\\\*\/g, '<strong>\$1<\/strong>'\)/);
  assert.match(source, /split\(\/\\n\\s\*\\n\/\)/);
  assert.match(source, /id="ai-draft-output" aria-live="polite"/);
  assert.match(source, /renderAiDraft\(aiDraft\?\.text \|\| ''\)/);
  assert.doesNotMatch(source, /id="ai-draft-output" rows="12" readonly/);
});

test('AI draft preview is safely escaped and formatted on generation and restore', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /const inline = value => safe\(value\)\.replace/);
  assert.match(source, /block\.split\('\n'\)\.map\(inline\)\.join\('<br>'\)/);
  assert.match(source, /output\.innerHTML = renderAiDraft\(aiDraft\.text\)/);
  assert.match(source, /id="ai-draft-output" aria-live="polite"/);
});
