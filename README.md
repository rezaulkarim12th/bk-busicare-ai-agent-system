# BK-BusiCare One

Responsive business workspace application for BK-BusiCare. The main branch includes 31 primary navigation menus and 23 local workspace modules, with a desktop sidebar and mobile expandable drawer.

## Current delivery status — 2026-12-30

- Web: GitHub Pages build/deploy succeeded in run [52571755653](https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52571755653).
- Windows: x64 build succeeded in run [52571755561](https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52571755561); 68 automated tests passed, 0 failed.
- Android signed release: run [52592349852](https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52592349852) failed during keystore Base64 decoding. The signing workflow was updated in commit `def097f`; a new manual signed build and signature verification remain required.
- Windows NSIS installer: PR [#49](https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/pull/49) is open for install/launch/uninstall validation and has not yet been merged.

## Run locally

1. Install Node.js 20 or later.
2. Run `npm ci`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## Local demo scope

Core Dashboard, Leads/CRM, Sales Pipeline, Content Planner, Store demo, Reports and Settings are available. The additional workspace modules support local record management and export in the current browser profile. Local demo data does not sync across devices or accounts.

## Authenticated workspace

When both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, the Supabase Auth/workspace portal is used. It includes email/password authentication, workspace selection, workspace-scoped Leads and Content operations, and team-management foundations. Server-side PostgreSQL RLS remains the security boundary. Never put a service-role key, database password or access token in browser variables.

## Important capability boundaries

The existence of a menu does not mean its external service is connected. Live Microsoft APIs, social publishing, Meta/Google/TikTok Ads, customer messaging, Shopify/WooCommerce, payment processing, shipping provider APIs, scheduled background automation, autonomous AI agent execution and AI video rendering require additional provider setup and end-to-end validation. External publishing, messaging, CRM mutations and ad spend must remain behind human approval.

See [FINAL_DELIVERY.md](FINAL_DELIVERY.md), [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md), and [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for release scope and remaining gates.
