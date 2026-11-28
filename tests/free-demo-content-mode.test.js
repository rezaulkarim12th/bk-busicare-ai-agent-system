import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('AI Content Studio provides an explicitly labeled local demo sample without invoking the AI endpoint', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /id="generate-demo-sample"/);
  assert.match(source, /DEMO SAMPLE — NOT AI-GENERATED/);
  assert.match(source, /fixed local template sample/);
  assert.match(source, /does not use an AI model, external API, or paid credits/);
  assert.match(source, /Free demo sample created locally\. No API call or credits used\./);
  assert.match(source, /\[DEMO SAMPLE\] /);
});

test('AI provider errors give a useful quota/rate-limit fallback message', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /AI provider quota or rate limit reached\. Use the free demo sample instead\./);
  assert.match(source, /AI provider request failed\. Use the free demo sample instead\./);
});

test('demo sample uses real line breaks and a valid compact brand hashtag', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.ok(source.includes("].join('\\n');"));
  assert.ok(source.includes("#BusinessGrowth #DigitalMarketing #BKBusiCare"));
});
