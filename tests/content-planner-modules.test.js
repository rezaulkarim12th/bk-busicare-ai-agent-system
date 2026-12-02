import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTENT_PLANNER_MODULES,
  getContentPlannerModule,
  getContentPlannerModules,
  isLiveExecutionEnabled
} from '../src/content-planner-modules.js';

test('Content Planner exposes the five approved submodules in order', () => {
  assert.deepEqual(
    getContentPlannerModules().map(module => module.id),
    ['social-content', 'meta-ads', 'google-ads', 'publishing-scheduling', 'campaign-reports']
  );
});

test('Meta Ads includes Facebook and Instagram campaign planning', () => {
  const meta = getContentPlannerModule('meta-ads');
  assert.ok(meta);
  assert.ok(meta.items.includes('Facebook Ads'));
  assert.ok(meta.items.includes('Instagram Ads'));
  assert.deepEqual(meta.providers, ['Meta']);
});

test('Google Ads includes Search, Display and YouTube planning', () => {
  const google = getContentPlannerModule('google-ads');
  assert.ok(google);
  assert.ok(google.items.includes('Search Ads'));
  assert.ok(google.items.includes('Display Ads'));
  assert.ok(google.items.includes('YouTube Ads'));
  assert.deepEqual(google.providers, ['Google Ads']);
});

test('unknown module IDs return null', () => {
  assert.equal(getContentPlannerModule('not-a-module'), null);
});

test('all modules remain planning-only; no live publishing or ad execution is enabled', () => {
  assert.ok(CONTENT_PLANNER_MODULES.every(module => module.execution === 'planning-only'));
  assert.ok(CONTENT_PLANNER_MODULES.every(module => !isLiveExecutionEnabled(module.id)));
  assert.equal(isLiveExecutionEnabled('unknown'), false);
});


import { readFile } from 'node:fs/promises';

test('Content Planner UI renders module navigation and a planning-only brief form', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /getContentPlannerModules/);
  assert.match(source, /data-planner-module/);
  assert.match(source, /planner-brief-form/);
  assert.match(source, /Planning mode · No live execution/);
  assert.match(source, /planner-download/);
});


test('Content Planner supports editing and duplicating saved content plans', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /data-edit-content/);
  assert.match(source, /data-copy-content/);
  assert.match(source, /openContentForm\(Number\(b\.dataset\.editContent\)\)/);
  assert.match(source, /openContentForm\(Number\(b\.dataset\.copyContent\),true\)/);
  assert.match(source, /data\.content\[index\]=values/);
  assert.match(source, /data\.content\.push\(values\)/);
  assert.match(source, /Copy of \$\{item\.title\}/);
  assert.match(source, /id="cancel-content"/);
});
