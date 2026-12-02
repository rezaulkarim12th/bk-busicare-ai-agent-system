import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('authenticated home dashboard exposes the approved ten workspace folders', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  for (const folder of ['AI Tools', 'Marketing', 'SEO Growth', 'Freelancing', 'Training', 'Projects', 'E-commerce', 'Team', 'Profile', 'Settings']) {
    assert.ok(source.includes("['" + folder + "'"), 'missing folder: ' + folder);
  }
  assert.match(source, /class="busicare-folder-grid"/);
  assert.match(source, /data-folder=/);
  assert.match(source, /busicare-bottom-nav/);
  assert.match(source, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
});

test('dashboard preserves authenticated data workflows and workspace security', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /supabase\.from\('leads'\)/);
  assert.match(source, /supabase\.from\('content_items'\)/);
  assert.match(source, /workspace_id:activeId/);
  assert.match(source, /Row Level Security \(RLS\)/);
  assert.match(source, /data-page="Leads"/);
  assert.match(source, /data-page="Team"/);
});

test('home quick-access categories navigate through the authenticated folder router', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  const quickAccess = ['AI Tools', 'Marketing', 'Freelancing', 'E-commerce', 'Training'];
  for (const folder of quickAccess) {
    assert.ok(source.includes('data-folder="' + folder + '"'), 'missing quick-access route: ' + folder);
    assert.ok(source.includes("['" + folder + "'"), 'missing folder destination: ' + folder);
  }
  assert.match(source, /querySelectorAll\('\[data-folder\]'\)/);
  assert.match(source, /page=b\.dataset\.folder/);
  assert.match(source, /portalView\(\);\s*bindDataActions\(\);/);
});

test('settings page communicates verified build and outstanding production release gates', async () => {
  const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');
  assert.match(source, /Workspace Settings & Release Readiness/);
  assert.match(source, /Latest Android debug build and web CI completed successfully/);
  assert.match(source, /Device QA, release signing and Play Store AAB are not complete/);
  assert.match(source, /OAuth apps, scopes, redirect URLs and secure callbacks are required/);
  assert.match(source, /Leaked Password Protection remains disabled/);
  assert.match(source, /External publishing, messaging, payments and advertising spend remain disabled/);
});
