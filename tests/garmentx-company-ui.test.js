import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../garmentx-company.html', import.meta.url), 'utf8');

test('GarmentX company registration prototype exposes the three company workspace views', () => {
  assert.match(html, /Company Registration &amp; Verification/);
  assert.match(html, /data-tab="register"/);
  assert.match(html, /data-tab="profile"/);
  assert.match(html, /data-tab="verification"/);
});

test('registration form validates required company identity and contact fields', () => {
  for (const field of ['legal', 'display', 'type', 'country', 'email', 'contact', 'address']) {
    assert.match(html, new RegExp('id="' + field + '"[^>]*required'));
  }
  assert.match(html, /type="email"/);
  assert.match(html, /type="url"/);
});

test('prototype clearly prevents false claims of backend submission or document storage', () => {
  assert.match(html, /does not submit or save company information/);
  assert.match(html, /No information was transmitted or saved/);
  assert.match(html, /Private document upload/);
  assert.doesNotMatch(html, /createClient\s*\(/);
  assert.doesNotMatch(html, /fetch\s*\(/);
});
