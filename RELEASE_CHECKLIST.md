# BK-BusiCare One — Final Release Checklist

Reviewed: 2026-12-30

## Application and UI/UX
- [x] 31 unique primary menu labels and registered routes.
- [x] 23 non-core workspace modules with local record create/read/delete and export.
- [x] Desktop navigation and mobile expandable drawer.
- [x] Navy, gold and off-white visual system.
- [x] Dashboard, Leads, Sales Pipeline, Content Planner, Store demo, Reports and Settings.
- [x] Microsoft Business Suite planning sections.
- [x] CSV export and validated JSON backup/restore.
- [x] Navigation and UI regression suite: 68 passed, 0 failed on Windows CI run 52571755561.

## Web
- [x] GitHub Pages build and deployment succeeded in run 52571755653.
- [ ] Recheck the Pages workflow queued after signing-workflow update commit `def097f`.
- [ ] Complete live browser authentication and cloud API acceptance tests.

## Windows
- [x] Windows x64 build completed in run 52571755561.
- [x] Artifact uploaded: `BK-BusiCare-One-Windows-0.2.0.exe`.
- [x] Artifact SHA-256 recorded: `0fc760009b88115dd37ab1ff4e5e9b7d7361c3d0252a62405923ef70639be2d6`.
- [ ] PR #49 NSIS installer build and install/launch/uninstall smoke test.
- [ ] Verify Windows installer signature and installation behavior on a clean Windows device.

## Android
- [ ] Signed release APK build and upload.
- [ ] Verify keystore Base64 secret. The 2026-12-29 run failed at Base64 decode before Gradle build.
- [x] Signing workflow updated in commit `def097f4bd94e8ff49eb4d8e6ea98f84f6823f49` to normalize whitespace, URL-safe Base64 and missing padding.
- [ ] Manually dispatch the updated signed release workflow.
- [ ] Confirm `apksigner verify --verbose` passes and record the APK SHA-256.
- [ ] Android 16 emulator install/launch/crash smoke test and physical-device QA.

## Backend and integrations
- [ ] Revalidate TEST Supabase project, Auth configuration, CORS allowlist and Edge Function versions.
- [ ] Execute two-user/two-workspace RLS and role-boundary tests.
- [ ] Configure and verify live AI provider only through server-side TEST secrets.
- [ ] Verify backup/restore, monitoring, privacy and incident-recovery procedures.
- [ ] Implement and test approved external integrations before describing them as connected.

## Release approval
- [ ] Review and merge PR #49 only after its Windows installer smoke test passes.
- [ ] Approve signed Android APK and final Windows installer only after artifact verification.
- [ ] Do not claim production SaaS readiness or enable real customer workflows until security and operational release gates pass.

## Current decision

The web app and Windows build are available, and the main-branch UI regression suite passed 68/68 tests. Signed Android APK and verified Windows NSIS installer remain outstanding. All 31 menus are navigable, but not every module is connected to a live external service.
