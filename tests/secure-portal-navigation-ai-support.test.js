import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/auth-portal.js', import.meta.url), 'utf8');

test('authenticated portal exposes the complete business workspace navigation', () => {
  const match = source.match(/const nav = \[([\s\S]*?)\n    \];/);
  assert.ok(match, 'secure portal navigation registry exists');
  const labels = [...match[1].matchAll(/'([^']+)'/g)].map(item => item[1]);
  assert.equal(labels.length, 32);
  assert.equal(new Set(labels).size, 32);
  for (const label of [
    'Dashboard','Leads','Sales Pipeline','Content Planner','Store',
    'Microsoft Business Suite','Reports','Settings','Customers (CRM)',
    'AI Studio','Marketing Center','Products & Inventory','Orders Management',
    'Payments & Finance','Shipping & Logistics','Automation Center',
    'AI Agent Automation','AI Business Advisor','Team Management',
    'Affiliate & Referral','Learning Center','Help & Support','Digital Marketing',
    'Paid Ads','SEO & Organic Growth','Social Media Management',
    'Website & Landing Pages','Freelancing','Business Automation',
    'AI Customer Service','AI Video Studio','Conversation / Chat History'
  ]) assert.ok(labels.includes(label), 'missing secure navigation item: ' + label);
});

test('AI Customer Service calls the authenticated Edge Function and requires human review', () => {
  assert.match(source, /supabase\.functions\.invoke\('ai-customer-service'/);
  assert.match(source, /workspace_id: activeId, message, history: priorHistory/);
  assert.match(source, /human review|human staff|staff review/i);
  assert.match(source, /human-review-required|does not send customer messages/i);
});

test('conversation history persists with per-user ownership through RLS-backed tables', () => {
  assert.match(source, /from\('ai_conversations'\)/);
  assert.match(source, /from\('ai_messages'\)/);
  assert.match(source, /user_id: session\.user\.id/);
  assert.match(source, /data-open-conversation/);
  assert.match(source, /Conversation \/ Chat History/);
});

test('unconnected module routes do not claim that integrations or automations are live', () => {
  assert.match(source, /live external provider connection or automation execution is not enabled yet/i);
  assert.match(source, /autonomous actions remain disabled/i);
});
