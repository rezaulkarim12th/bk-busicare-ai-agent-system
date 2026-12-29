import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');

function readNavigationLabels() {
  const block = source.match(/const nav=\[([\s\S]*?)\n\];/);
  assert.ok(block, 'the primary navigation registry must exist');
  return [...block[1].matchAll(/\['([^']+)','[^']+'\]/g)].map(match => match[1]);
}

function readWorkspaceModuleNames() {
  const block = source.match(/const moduleWorkspaces=\{([\s\S]*?)\n\};/);
  assert.ok(block, 'the workspace module registry must exist');
  return [...block[1].matchAll(/^\s*'([^']+)':\{/gm)].map(match => match[1]);
}

test('all 31 approved primary menus exist exactly once and have a page route', () => {
  const labels = readNavigationLabels();
  assert.equal(labels.length, 31);
  assert.equal(new Set(labels).size, 31);
  assert.match(source, /nav\.map\(\(\[n,i\]\)=>.*data-page=/s);
  assert.match(source, /nav\.some\(\(\[name\]\)\s*=>\s*name\s*===\s*nextPage\)/);
  for (const label of labels) {
    assert.ok(source.includes(`['${label}'`), `missing navigation item: ${label}`);
  }
});

test('every non-core menu has a workspace, submenu and record CRUD wiring', () => {
  const labels = readNavigationLabels();
  const modules = readWorkspaceModuleNames();
  const core = new Set([
    'Dashboard', 'Leads', 'Sales Pipeline', 'Content Planner',
    'Store', 'Microsoft Business Suite', 'Reports', 'Settings'
  ]);
  assert.equal(modules.length, 23);
  assert.deepEqual(new Set(labels.filter(label => !core.has(label))), new Set(modules));
  assert.match(source, /Object\.fromEntries\(Object\.keys\(moduleWorkspaces\)\.map/);
  assert.match(source, /id="module-record-form"/);
  assert.match(source, /data-module-delete/);
  assert.match(source, /id="module-export"/);
  assert.match(source, /localStorage\.setItem\(moduleStorageKey\(name\)/);
  assert.match(source, /function bindModuleWorkspace\(name\)/);
});

test('mobile workspace drawer is keyboard-accessible and exposes all menu items', () => {
  assert.match(source, /data-menu-toggle/);
  assert.match(source, /aria-expanded="false"/);
  assert.match(source, /aria-controls="workspace-nav"/);
  assert.match(source, /sidebar\?\.classList\.toggle\('menu-open'\)/);
  assert.match(source, /menuToggle\.setAttribute\('aria-expanded'/);
  assert.match(styles, /\.sidebar\.menu-open #workspace-nav/);
  assert.match(styles, /@media\(max-width:700px\)/);
  assert.match(styles, /:focus-visible/);
});

test('the approved premium navy, gold and off-white visual system remains present', () => {
  assert.match(styles, /--bk-gold:#d7ad55/i);
  assert.match(styles, /#0b1d34/i);
  assert.match(styles, /#f6f4ef/i);
  assert.match(styles, /linear-gradient\(135deg,#f4dda0,#d7ad55\)/i);
});
