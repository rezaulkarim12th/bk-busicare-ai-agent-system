import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { AI_AGENT_AUTOMATION_MODULES } from '../src/ai-agent-automation.js';

test('AI Agent Automation exposes the ten approved modules in the agreed order', () => {
  assert.deepEqual(
    AI_AGENT_AUTOMATION_MODULES.map(module => module.name),
    [
      'Agent Management',
      'Task Assignment',
      'Workflow Builder',
      'Knowledge Base',
      'Integrations',
      'Execution Logs',
      'Security & Permissions',
      'Testing & QA',
      'Analytics & Reports',
      'Settings'
    ]
  );
  assert.equal(AI_AGENT_AUTOMATION_MODULES.length, 10);
});

test('AI Agent Automation modules have unique stable IDs and descriptions', () => {
  const ids = AI_AGENT_AUTOMATION_MODULES.map(module => module.id);
  assert.equal(new Set(ids).size, 10);
  assert.ok(AI_AGENT_AUTOMATION_MODULES.every(module =>
    /^[a-z0-9-]+$/.test(module.id) &&
    typeof module.description === 'string' && module.description.length > 0
  ));
});

test('app navigation includes AI Agent Automation and renders the ten module cards as setup-pending', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /\['AI Agent Automation','✧'\]/);
  assert.match(source, /if\(page==='AI Agent Automation'\)return renderAgentAutomation\(\)/);
  assert.match(source, /Setup pending/);
  assert.match(source, /operational workflows, integrations, permissions and execution services are not enabled/);
});

test('Business Services includes the five approved service sections and AI automation subtopics', async () => {
  const source = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(source, /'Business Services':\['Digital Marketing','Paid Ads','SEO & Organic Growth','E-commerce','Business Automation & AI Solutions'\]/);
  assert.match(source, /id:'business-automation-ai',name:'Business Automation & AI Solutions'/);
  for (const item of ['AI Chatbot & Customer Support','Business Process Automation','CRM & Lead Automation','AI Workflow Integration','Business Reporting Automation']) {
    assert.ok(source.includes(item));
  }
  assert.match(source, /'Business Automation & AI Solutions':'#business-automation-ai'/);
});
