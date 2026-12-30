# BK-BusiCare One

Responsive business workspace application for BK-BusiCare. The main branch includes 31 primary navigation menus and 23 local workspace modules, with a desktop sidebar and mobile expandable drawer.

## Current delivery status — 2026-12-30

- Web: GitHub Pages Run #685 succeeded: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52702104155. The latest documentation update has triggered Run #686: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52702712880 (queued at last check).
- Windows: Installer Run #69 succeeded: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52702104113. The NSIS x64 installer was packaged, installed, launched, uninstalled and uploaded successfully. Artifact: `BK-BusiCare-One-Windows-NSIS-x64`; SHA-256: `d835a2456f52650fbff66206381edc72d080da36ce37cf1893c17aeee1e29437`.
- Android signed release: Run #23 succeeded: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52672129873. Keystore validation, signed APK build, signature verification and artifact upload passed. Artifact: `BK-BusiCare-One-Android-Signed-Release-APK`; SHA-256: `9d7854bf64599b2096b8aff4035a5083bb1fb45db3a47754490bcc84d6afc3b4`.
- UI/UX: 31 primary menu routes and 23 local workspace modules are registered. The earlier Windows regression run passed 68/68 automated tests.
- Remaining acceptance: physical Android install/login/navigation/crash QA, live Supabase Auth/RLS/API validation, and provider-specific end-to-end tests.

## Run locally

1. Install Node.js 20 or later.
2. Run `npm ci`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## Local demo scope

Core Dashboard, Leads/CRM, Sales Pipeline, Content Planner, Store demo, Microsoft Business Suite, Reports and Settings are available. The additional workspace modules support local record management and export in the current browser profile. Local demo data does not sync across devices or accounts.

## Authenticated workspace

When both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured, the Supabase Auth/workspace portal is used. It includes email/password authentication, workspace selection, workspace-scoped Leads and Content operations, and team-management foundations. Server-side PostgreSQL RLS remains the security boundary. Never put a service-role key, database password or access token in browser variables.

## Important capability boundaries

The existence of a menu does not mean its external service is connected. Live Microsoft APIs, social publishing, Meta/Google/TikTok Ads, customer messaging, Shopify/WooCommerce, payment processing, shipping provider APIs, scheduled background automation, autonomous AI agent execution and AI video rendering require additional provider setup and end-to-end validation. External publishing, messaging, CRM mutations and ad spend must remain behind human approval.

See [FINAL_DELIVERY.md](FINAL_DELIVERY.md), [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md), and [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) for release scope and remaining gates.
