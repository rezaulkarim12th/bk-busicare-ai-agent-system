# BK-BusiCare One — Final Release Checklist

Reviewed: 2026-12-30

## Application and UI/UX
- [x] 31 unique primary menus and registered routes.
- [x] 23 workspace modules with local create/read/delete and JSON export.
- [x] Desktop sidebar and responsive mobile navigation drawer.
- [x] Premium navy, gold and off-white visual system.
- [x] Core business modules and Microsoft Business Suite planning sections.
- [x] CSV lead export and validated JSON backup/restore.
- [x] Automated UI/navigation regression suite previously passed 68/68 tests.

## Web
- [x] GitHub Pages Run #685 completed successfully: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52702104155
- [x] Live web app published: https://rezaulkarim12th.github.io/bk-busicare-ai-agent-system/
- [ ] Complete live browser authentication and cloud API acceptance tests.

## Windows
- [x] Run #69 completed successfully: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52702104113
- [x] NSIS x64 installer packaged and uploaded.
- [x] Automated install, launch and uninstall smoke test passed.
- [x] Artifact SHA-256: d835a2456f52650fbff66206381edc72d080da36ce37cf1893c17aeee1e29437
- [ ] Verify behavior on a separate clean Windows device if available.

## Android
- [x] Signed release APK built and uploaded: https://github.com/rezaulkarim12th/bk-busicare-ai-agent-system/actions/runs/52672129873
- [x] Keystore validation, signed build and APK signature verification passed.
- [x] Artifact SHA-256: 9d7854bf64599b2096b8aff4035a5083bb1fb45db3a47754490bcc84d6afc3b4
- [ ] Install/launch/login/navigation/crash smoke test on Android 16 emulator.
- [ ] Physical Android device QA.

## Backend and integrations
- [ ] Revalidate TEST Supabase Auth, CORS and Edge Function configuration.
- [ ] Execute two-user/two-workspace RLS and role-boundary acceptance tests.
- [ ] Verify server-side AI provider setup using TEST secrets only.
- [ ] Verify backup/restore, monitoring, privacy and recovery procedures.
- [ ] Complete end-to-end tests for any approved external provider integration.

## Release decision
- [x] Web deployment succeeded.
- [x] Windows NSIS installer CI build and install/launch/uninstall test succeeded.
- [x] Android signed APK CI build and signature verification succeeded.
- [ ] Physical Android QA and live backend acceptance remain open.
- [ ] Do not claim all SaaS integrations or full production readiness until their acceptance gates pass.

## Current status

The web application, Android signed APK and Windows installer are built and available. Windows Run #69 passed its packaging and install/launch/uninstall smoke test. GitHub Pages Run #685 succeeded. All 31 primary menus have registered routes and the 23 workspace modules have local record workflows. Live Supabase acceptance, physical-device QA and provider integrations remain separate outstanding checks.
