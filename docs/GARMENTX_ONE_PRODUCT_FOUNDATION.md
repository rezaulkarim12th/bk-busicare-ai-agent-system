# GarmentX One — Product Foundation

**Brand owner:** BK-BusiCare  
**Product:** GarmentX One  
**Positioning:** Professional networking + garment-industry business super app  
**Initial market:** Bangladesh  
**Expansion market:** International  
**Languages:** Bangla and English  
**Experience:** LinkedIn-inspired professional network combined with industry-specific commerce, operations, automation and customer service.

## Product vision

GarmentX One connects garment and textile industry professionals and gives factories, buyers, suppliers and service providers one secure place to build relationships, discover opportunities and manage business workflows. It is not a LinkedIn clone: its professional feed and networking are tailored to the garment industry and connected to purpose-built commerce and factory workflows.

## Primary user types

- Platform owner / platform administrator (BK-BusiCare)
- Factory or manufacturer owner and company administrator
- Buyer / sourcing professional
- Supplier / textile mill / accessories vendor
- Brand, retailer and e-commerce seller
- Employee / HR manager / production manager / finance user
- Service provider (logistics, inspection, compliance, marketing)
- Public visitor / prospective member

A person may hold more than one business role. Company membership and permissions must be scoped to a company/workspace, not inferred from a public profile.

## Core product areas

### Professional network (LinkedIn-inspired)

- Individual professional profiles, skills, experience and industry roles
- Verified company pages and company profiles
- Follow, connect, connection requests and suggestions
- Feed posts: text, image, video and article links
- Reactions, comments, shares, bookmarks and reporting
- Direct messages and business conversations
- Industry groups, communities, events and professional updates
- Jobs, vacancies, candidate discovery and recruitment
- Search for people, companies, products and business opportunities

### 11 business modules

1. **Garments Business Management** — company workspace, factory profile, business documents and operating overview.
2. **B2B & B2C Marketplace** — product/service listings, wholesale and retail discovery, enquiries and quote requests.
3. **E-commerce Business Services** — seller storefronts, catalogue, product variants, pricing, promotions and storefront operations.
4. **Buyer & Supplier Network** — buyer/supplier directories, verified profiles, sourcing requests, RFQs and relationship tracking.
5. **Production & Inventory Management** — production orders, stages, capacity, raw materials, stock movements and low-stock alerts.
6. **Accounting & Finance** — income/expense records, invoices, receivables, payables and exportable reports; regulated financial functions require provider and compliance review.
7. **HR & Payroll** — employee records, attendance, leave, payroll calculations and role-based access; payroll outputs require local legal/accounting validation.
8. **Import & Export Services** — shipment milestones, document checklist, logistics contacts and trade workflow tracking; no customs filing or legal guarantee without approved integrations.
9. **Digital Marketing Services** — campaign planning, content calendar, approved social integrations and performance reporting.
10. **AI Automation Services** — role-aware assistant, drafting, summaries, alerts and human-approved workflow automation.
11. **Business Analytics & Reporting** — company-scoped dashboards, operational KPIs, sales, orders, production and inventory analytics.

### E-commerce automation

- Store and catalogue management
- Product variants, price lists and stock synchronization
- Cart and order lifecycle: draft → placed → accepted → processing → shipped → delivered / cancelled
- Invoice and packing-list drafts
- Delivery status and customer notifications
- Abandoned-cart reminders (consent and channel policy required)
- Returns, refunds and complaints workflow
- Sales and conversion analytics

**Release guardrail:** live checkout, payment capture, refunds and financial settlement remain disabled until a payment provider is selected, sandbox and end-to-end tests pass, and the owner approves production activation.

### Customer service

- Unified customer inbox for website/app chat and approved messaging channels
- AI-assisted FAQ and product/order-status responses
- Bangla and English responses
- Human handoff, assignment, priority and SLA tracking
- Customer history and conversation audit trail
- Complaint, return and escalation management
- Approved templates and opt-in/consent controls

**Release guardrail:** AI responses must be clearly attributable, bounded by company knowledge and permissions, and allow human takeover. No unsolicited outbound messages.

## Multi-tenant security model

- Separate personal identity from company membership.
- Every company-owned record carries a workspace/company identifier.
- Enforce tenant isolation in PostgreSQL Row Level Security (RLS), not only in the UI.
- Roles are permission-based and company-scoped: owner, admin, manager, staff and viewer, with module-specific permissions.
- Public profile/feed data is separated from private company operations, finance, HR and customer data.
- Apply least privilege, server-side authorization, input validation, rate limits and audit events.
- Never expose Supabase service-role keys, database passwords, provider API keys or OAuth secrets in browser code, commits or chat.
- Keep external publishing, payments, refunds, customer messaging and other consequential actions behind explicit human approval until separately reviewed.

## Architecture direction

Build on the existing BK-BusiCare Vite + Supabase foundation where it is suitable; do not replace working authentication, tenancy or security controls without evidence and a migration plan. Keep feature work on a dedicated branch and use pull requests for review.

- **Client:** responsive web app first; Android/iOS delivery follows the existing mobile packaging and release gates.
- **Identity:** Supabase Auth.
- **Data:** PostgreSQL with RLS and versioned migrations.
- **Server operations:** authenticated Supabase Edge Functions for privileged workflows and integrations.
- **Files:** private object storage buckets with scoped access and signed URLs where appropriate.
- **Realtime:** only for features that need it (chat, order updates, notifications), with tenant-aware authorization.
- **Integrations:** OAuth and provider secrets stored server-side; request only required scopes.
- **Observability:** audit events, structured error handling, metrics, backup/restore drills and retention policies.

## Delivery phases and acceptance gates

### Phase 0 — Foundation (current)
- Product scope, personas, navigation and domain model
- Architecture and threat model
- Confirm branch strategy and preserve existing BK-BusiCare application
- Define initial design system and Bangla/English content structure

**Acceptance:** reviewed product specification, no production changes, no secrets in source control.

### Phase 1 — Identity and professional network
- Registration/login, profiles, company pages and memberships
- Connections/follows, feed, posts, reactions and comments
- Search, notifications, reporting and moderation foundations

**Acceptance:** RLS tests prove user/company isolation; role boundaries and moderation flows pass.

### Phase 2 — Marketplace and buyer/supplier workflows
- Listings, categories, enquiries, RFQs, quote comparison and saved suppliers
- Seller storefront and B2B/B2C catalogue

**Acceptance:** ownership, visibility, listing moderation and enquiry authorization tests pass.

### Phase 3 — E-commerce operations and customer service
- Cart/order workflow, stock reservation, order tracking and returns
- Customer inbox, FAQ assistant, human handoff and audit trail

**Acceptance:** concurrency-safe stock handling, idempotent order operations, consent controls and end-to-end tests pass. Payment remains disabled until separately approved.

### Phase 4 — Factory and business operations
- Production, inventory, finance, HR/payroll and import/export workflows
- Company-scoped reports and exports

**Acceptance:** module-specific permissions, data validation, auditability and Bangladesh localization review pass.

### Phase 5 — AI, integrations and international readiness
- AI assistant and approved automation
- Social, messaging, logistics and payment integrations
- Localization, currency/time-zone support and regional compliance review

**Acceptance:** provider approvals, secret management, rate limits, human approval controls and production runbooks pass.

## Explicit non-goals for the first release

- Claiming full ERP, banking, payroll-law or customs compliance before specialist review
- Live payment processing before provider approval and sandbox certification
- Automated social posting or outbound messaging without user approval and platform permissions
- Using real customer, employee or financial data in demo environments
- Changing the existing BK-BusiCare Production Supabase project as part of initial foundation work

## Initial release definition

The first usable GarmentX One release should deliver secure accounts, personal and company profiles, a professional feed, connections, company pages, buyer/supplier discovery, marketplace listings, enquiries, and a customer-service inbox foundation. Factory ERP modules and live payments should follow in separately tested releases rather than being represented as complete prematurely.
