# GarmentX One — Company Registration & Verification Foundation

**Product:** GarmentX One  
**Brand owner:** BK-BusiCare  
**Positioning:** Professional networking and commerce platform for the garment and textile industry.  
**Markets:** Bangladesh first; international expansion.  
**Languages:** Bangla and English.

## Existing repository baseline

The current repository already has a Vite browser MVP and a Supabase Auth/workspace portal. Workspace creation and membership are protected by Edge Functions and PostgreSQL RLS. This is not yet a GarmentX One production application. The current store is a catalogue preview only; it does not accept live orders or payments. See `docs/IMPLEMENTATION_STATUS.md` for the dated release evidence and remaining gates.

## Product decision

The next product increment is **Company Registration & Business Profile**, built on top of the existing authenticated workspace model. Do not create a second identity system. A signed-in user creates or joins a workspace; an authorized workspace owner/admin completes the company profile. Verification is a separate review process and must never be self-awarded by a company user.

## Company profile fields

Required at initial submission:
- Legal / registered company name
- Public display name
- Country and business address (country is mandatory; address fields depend on country)
- Business type: garment factory, manufacturer, buying house, brand/retailer, exporter, supplier, service provider, or other
- Primary contact name and business email
- Preferred platform language

Optional at initial submission:
- Website and public company description
- Business phone
- Factory / office location details
- Product and capability tags (e.g. knit, woven, denim, sweater, printing, washing, accessories)
- Export markets and certifications (claims are informational until reviewed)

Sensitive verification evidence must not be stored in public profile columns or exposed to ordinary workspace members. Use a private storage location with narrowly scoped access and a reviewed upload policy. Do not request national ID or personal documents unless a documented legal/business need is established.

## Verification lifecycle

Statuses: `not_submitted` → `pending` → `verified` or `rejected`; rejected profiles may be resubmitted after correcting the stated issues.

- Company owner/admin can create and edit the profile and submit a verification request.
- Company members can read the public-safe company profile according to workspace membership policy.
- Only a separately authorized platform reviewer can approve/reject verification.
- Every review decision records reviewer, timestamp, reason, and prior/new status in an audit trail.
- A verified badge is displayed only when the server-side status is `verified`.
- Never trust a client-supplied `verified` boolean or role claim.

## Data and security design

Proposed tables (names are provisional until migration review):
1. `company_profiles`: one profile per workspace; public-safe business identity and descriptive fields.
2. `company_verification_requests`: submission state, reviewer decision metadata, and references to private evidence objects. No public read access to evidence.
3. Reuse the existing workspace membership and audit model; do not duplicate users or memberships.

Required controls:
- RLS on every new table, deny-by-default.
- Workspace members may read only profiles for workspaces they belong to.
- Owner/admin may insert/update their own workspace profile; ordinary members/viewers are read-only.
- Verification decisions are server-side only, using a narrowly scoped reviewer authorization check.
- Private evidence storage is not publicly accessible; downloads require short-lived authorized access.
- Validate lengths, enum values, URL formats, country codes, and file type/size server-side.
- No service-role key in browser code; no secrets in Git or chat.
- Keep production untouched. Develop and test against the isolated TEST project only.

## UX scope for this increment

1. Company setup prompt after workspace creation (and a Company Profile entry in the signed-in navigation).
2. Responsive profile form with Bangla/English labels.
3. Profile preview showing completion status.
4. Verification submission screen with checklist and clear pending/rejected states.
5. Verified badge only after reviewer approval.
6. Accessible validation, loading, empty, success, and error states.

Do not build a public company directory, buyer/supplier matching, social feed, messaging, order acceptance, checkout, or payment in this increment. Those are later phases and require their own schemas, permissions, and acceptance tests.

## Acceptance criteria

- Existing signup/login/workspace/lead/content flows remain unchanged.
- A workspace owner can create and edit exactly one company profile for their workspace.
- A viewer/member cannot modify company profile data.
- A user from another workspace cannot read or modify the profile through direct API calls.
- A company cannot set its own verification status to verified, including through direct API calls.
- A reviewer decision is authorized server-side and creates an immutable audit event.
- Private evidence cannot be fetched anonymously or by a non-member/non-reviewer.
- Mobile layout works at 360px width without horizontal overflow.
- Automated migration, RLS, authorization, validation, and UI tests pass in CI.
- No real customer documents or production data are used during development.

## Delivery sequence

1. Review existing migrations, workspace authorization helpers, and audit schema.
2. Implement the migration and RLS tests against the repository's local Supabase CI.
3. Implement the Company Profile UI using the existing authenticated portal.
4. Add reviewer-only verification workflow only after its authorization model is reviewed.
5. Deploy to the isolated TEST project using the documented preview → owner-confirmed apply workflow.
6. Run two-workspace/two-role API tests and mobile UI acceptance.
7. Update `docs/IMPLEMENTATION_STATUS.md` with exact evidence; do not claim production readiness from a green build alone.

## Explicit non-goals and release boundary

This plan does not claim that company registration, verification, buyer/supplier networking, e-commerce automation, customer service, or payments are implemented. It is a reviewed product/engineering specification for the next development increment. Production deployment and any use of live business data remain blocked pending the existing release gates and owner approval.
