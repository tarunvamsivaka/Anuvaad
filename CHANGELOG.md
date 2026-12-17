# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.3] - 2026-12-17

### Fixed
- **Render Runtime & Wheel Compatibility:** Pinned Python `3.11.11` via `.python-version` and `render.yaml`, and constrained `tree-sitter-language-pack>=1.20.0,<2.0.0` for `manylinux_2_34` wheel compatibility.
- **Health Endpoint Rate-Limit Exemption:** Exempted `/health`, `/health/live`, `/health/ready`, and `/health/*` from IP rate limiting in `app/api/middleware/rate_limit.py` with a regression test.

### Changed
- **Streaming Gemini Model Alignment:** Updated `app/services/ai/streaming.py` BYOK and `"gemini"` provider branches from deprecated `gemini-2.0-flash` / `gemini-1.5-flash` to `gemini-3.5-flash-lite` to match `app/services/ai/completion.py`.
- **Dependency Maintenance:** Merged Dependabot frontend (`tailwind-merge`, `@tailwindcss/postcss`, `lucide-react`, `@supabase/supabase-js`), backend (`psycopg`, `tree-sitter-typescript`), and GitHub Actions (`codeql-action`, `docker/build-push-action`, `upload-artifact`) updates.

## [2.1.2] - 2026-12-14

### Changed
- **Accurate Free-Tier AI Privacy Disclosure:** Updated inline disclosures on `/` and `/dashboard/translate`, `/privacy`, and `/explain/[lang]` FAQs to accurately reflect third-party free-tier AI provider terms (Groq, Google Gemini free tier, NVIDIA NIM, OpenRouter) and added an explicit warning not to submit passwords, API keys, proprietary source code, or personal secrets.
- **Model List Reconciliation:** Removed stale `gemini-2.0-flash` and `gemini-1.5-flash` references from `app/services/ai/completion.py` in favor of the V2.1 `gemini-3.5-flash-lite` source of truth.
- **Test Suite Hygiene:** Pruned obsolete V1 enterprise and tier-limit skipped tests so `pytest` reflects Anuvaad V2 core paths.
- **Documentation:** Synchronized `CHANGELOG.md` across `v2.1.0`, `v2.1.1`, and `v2.1.2`.

## [2.1.1] - 2026-12-04

### Added
- **Programmatic SEO & Student Workbench:** Added 6 statically generated `/explain/[lang]` landing pages (`python`, `java`, `c`, `cpp`, `javascript`, `sql`), structured JSON-LD data, and student workbench shortcuts.
- **Consolidated Documentation & Backups:** Consolidated V2 documentation under `docs/` with `docs/INDEX.md` and added automated weekly Supabase `pg_dump` backups via GitHub Actions.

### Changed
- **Security & Architecture:** Hardened CSP/COOP headers and extracted the shared `useTranslationWorkbench` hook across `/` and `/dashboard/translate`.

## [2.1.0] - 2026-12-04

### Changed
- **Upgraded 4-Provider Model Chain:** Updated `app/services/ai/completion.py` to `openai/gpt-oss-120b` / `openai/gpt-oss-20b`, `gemini-3.5-flash-lite`, `nvidia/nemotron-3.5-lightning-30b-a3b`, and `openrouter/free`.
- **Routing & Failover Resilience:** Added heavy-code Gemini routing (`>90 lines` or `>3500 chars`) and truncated-JSON failover & salvage with `v2.2` cache key.

## [2.0.0] - 2026-12-03

### Changed
- **Lightweight 3-Page Editorial Reset:** Replaced the V1 multi-page enterprise cockpit with a calm 3-page editorial web app (`/` Home, `/dashboard/translate` Studio, `/dashboard/history` Saved) built on `#FAF8F4` paper surfaces, `Newsreader` + `Figtree` + `JetBrains Mono` + `Caveat` typography, and inline SVG doodles.
- **Frontend Diet:** Removed `@monaco-editor/react`, `@babel/*`, `framer-motion`, `posthog-js`, `@sentry/nextjs`, `cmdk`, and `canvas-confetti` in favor of native `<textarea>` editors and CSS animations.
- **4-Provider Free-Tier AI Failover:** Added `NVIDIA_API_KEY` (`https://integrate.api.nvidia.com/v1`) and updated the failover chain to Groq (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`) → Gemini (`gemini-2.5-flash`) → NVIDIA NIM (`meta/llama-3.1-8b-instruct`) → OpenRouter (`openrouter/free`).
- **Streamlined API & Free Access:** Gated legacy enterprise routers behind `ENABLE_ENTERPRISE_ROUTERS=false`, removed Pro/billing UI gating, defaulted authenticated privacy preferences to allow Cloud AI and history saving, and added `/api/v1/translate/code-to-english` (`simple` / `student` tones) and `/api/v1/translate/sync`.
- **Resilience & Error UX:** Added `_clean_env()` sanitization in `app/core/config.py`, a 10s `AbortController` timeout on Saved History loading, and a calm inline `NoticeCard` with retry/dismiss actions.

### Data integrity
- Added `docs/REAL_DATA_AUDIT.md` documenting that the checked-in benchmark scorecard has stale/inconsistent repository metadata and labels transform validation as upstream test success. No replacement figures were invented because no dated authoritative source or upstream test results were supplied.

## [1.3.0] - 2026-11-02

### Fixed
- **[BE-01/DO-02]** `render.yaml` `startCommand` changed from bare `uvicorn` (single-worker) to `gunicorn` with `UvicornWorker` and `--workers 4 --timeout 120` — prevents SSE stream starvation of health checks in production.
- **[BE-03]** Billing router now gated behind `ENABLE_BILLING` flag in `app/main.py` — Stripe/Razorpay endpoints no longer exposed unconditionally.
- **[DO-03]** CRON_SECRET enforcement hardened on `/api/v1/cron/prune` — returns HTTP 503 if `CRON_SECRET` is empty.
- **[FE-01]** `<EdgeWarmup />` moved inside `<AuthProvider>` scope in root `layout.tsx`.
- **[FE-02]** `openGraph.url` now derived from `NEXT_PUBLIC_FRONTEND_URL` env var — fixes OG metadata in Vercel preview deployments.
- **[R-05]** BYOK vault entropy source migrated from `navigator.userAgent` to stable per-device `localStorage` UUID (`anuvaad_byok_device_entropy_v1`) — eliminates key invalidation on browser updates.

### Security
- **[TS-01]** Removed blanket `tests/` path exclusion from `.gitleaks.toml`; replaced with precision regex allowlist for known synthetic CI fixture strings.
- **[DO-01/REM-02]** `keep-warm.yml` cron schedule formally disabled — decommission notice added, `workflow_dispatch` retained for manual diagnostics only.

### Changed
- **[Gap §5.2]** `WEB_CONCURRENCY` updated from `"2"` to `"4"` in `render.yaml` and all documentation.
- **[FE-03]** DM Sans font deferred from root `layout.tsx` to landing page layout — removes ~20-40 KB from dashboard critical font path.
- **[BE-02]** `sso.py` documented as planned Phase-3B feature with `TODO` comment in `app/main.py` (not yet registered).
- **[DO-04]** `docker-compose.prod.yml` audited and aligned with `render.yaml`.

### Performance
- **[FE-03]** Dashboard LCP improved: DM Sans no longer loaded on every route.

### Tests
- **[TS-03]** `test_enterprise_sso.py` expanded to 13 test scenarios (tenant lookup, SAML authorize/callback, state signing/expiry/tampering).
- **[TS-04]** `test_share_link_expiry.py` expanded to 14 test scenarios (boundary, type coercion, immutability, permanent links).
- **[REM-08]** `test_migrations.py` gains `test_alembic_downgrade_roundtrip_at_head`; CI migration job now runs bidirectional round-trip as an explicit gate.

### Docs
- **[Gap §5.3]** `docs/SECURITY_AND_PRIVACY_WHITEPAPER.md` updated with Frontend CSP documentation.
- **[FE-04]** `frontend/.env.example` documents `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` with staging guidance.
- **[Gap §5.1]** `SECURITY.md` at repository root verified and confirmed complete.

## [1.2.0] - 2026-11-02
### Consumer Product Transformation & Resilience Architecture (2026-10-14)

#### Frontend & Build System (Milestone 1)
- **TypeScript Build Isolation:** Excluded test files, specs, Vitest, and Playwright from production `tsconfig.json` to eliminate Next.js typecheck pollution. Created dedicated `tsconfig.test.json`.
- **Next.js 16 & Sentry Hardening:** Added Turbopack optimization, `optimizePackageImports: ["lucide-react", "@radix-ui/react-icons"]`, and conditionally wrapped `withSentryConfig` to prevent credential errors during preview and local builds.
- **Deterministic E2E Mocking:** Implemented `e2e/mock-api.ts` intercepting SSE translation streams (`/api/code-to-english`, `/api/generate-from-english`) and health probes.

#### UX & Streaming Performance (Milestone 2)
- **`requestAnimationFrame` Stream Buffer:** Created `src/lib/stream-consumer.ts` scheduling Zustand updates at at most 60 FPS (16.6ms intervals) with guaranteed zero-drop synchronous final flush.
- **Dual-Pane BlockCard Memoization:** Normalized block state in `useTranslationStore` (`blockIds` array + `blocksById` dictionary). Memoized `BlockCard` with `useShallow`, `overflowAnchor: "auto"`, and min-h skeleton to prevent Cumulative Layout Shift (CLS).

#### Performance, Cache & Pre-Warming (Milestone 3)
- **Cold-Start Pre-Warming:** Added `use-backend-prewarm.ts` firing non-blocking `/health/live` requests on mount with a 2500ms watchdog status banner and exponential backoff retry.
- **Two-Tier L1/L2 Cache:** Implemented in-process `TTLCache(maxsize=512, ttl=600)` in `app/core/cache.py` fronting Upstash Redis (L2) to cut Redis command consumption by ~80%.
- **Semantic AST Hash Deduplication:** Added `app/services/ast_cache.py` stripping comments, docstrings, and whitespace before computing SHA-256 digests to bypass LLM inference on identical AST structures.

#### Product Access & Security (Milestone 4)
- **OAuth Draft Persistence:** Wrapped `useTranslationStore` with Zustand `persist` in `sessionStorage` (`anuvaad-active-draft`), preserving draft code across Google OAuth login loops.
- **Guest Sandbox:** Implemented client-side 3-translation per 24-hour limit tracker (`anuvaad_guest_usage`) before showing auth modal.
- **Encrypted Client-Side BYOK Vault:** Built `src/lib/byok-vault.ts` with AES-GCM 256-bit encryption in IndexedDB for personal Gemini API keys.
- **BYOK Backend Routing:** Added `X-User-LLM-Key` header consumption in `/api/code-to-english` and `/api/generate-from-english`, routing directly through user's key without quota deductions, strictly redacting key in logs.

#### Responsive UX & SEO (Milestone 5)
- **Mobile Segmented Switcher:** Built accessible 3-way toggle `[ Code | English | Split ]` with 44px touch targets and full keyboard navigation.
- **Dynamic SEO & Social Sharing:** Implemented Next.js App Router `robots.ts`, `sitemap.ts`, OpenGraph metadata, and social preview cards for `/share/[id]`.

#### Health Probes & Security Invariants (Milestone 6)
- **Split Health Probes:** Added sub-10ms `/health/live` liveness endpoint and dependency-checking `/health/ready` endpoint.
- **Prometheus Metrics Proxy:** Added root `/metrics` proxy with HTTP Basic Auth.
- **Automated Regression Suite:** Added comprehensive test coverage in `tests/test_security_boundaries.py`, `tests/test_health.py`, `tests/test_byok.py`, `tests/test_ast_cache.py`, and `tests/test_streaming.py` validating all 7 architectural security invariants.

### Startup Transformation Audit Remediation (2026-08-12)

#### Security
- **N-CRIT-01:** Sanitized `.env` — replaced all real production credentials with clearly labelled placeholders. File is gitignored (confirmed via `git ls-files`). Operators should rotate any previously exposed keys.
- **N-MED-04:** `/api/health` now omits `critical_missing` env-var names from the public response. New `/api/health/detailed` endpoint (protected by metrics HTTP Basic Auth) provides full diagnostic breakdown.

#### Architecture
- **N-HIGH-01:** Removed private-symbol backward-compat re-exports (`_allowed_origins_set`, `IS_PRODUCTION`) from `app/main.py` — these were hidden couplings to internal middleware state.
- **N-MED-01:** Eliminated duplicate `HISTORY_LIMIT_PRO` / `HISTORY_LIMIT_FREE` `os.getenv()` definitions in `quota.py`; now imports from the single canonical source in `config.py` (completes Arch#2.8).
- **N-MED-05:** Replaced two hardcoded `"https://getanuvaad.vercel.app"` strings in `ai.py` OpenRouter client init with `FRONTEND_URL` from config — automatically correct across all environments.

#### API & Developer Experience
- **N-MED-03:** Added rich OpenAPI metadata to FastAPI app (`version`, `description`, `contact`, `license_info`, `openapi_tags`). `/docs` and `/redoc` are now disabled in production (`ENV=production`) to prevent public API surface exposure.
- **N-LOW-04:** Expanded `PROJECT.md` Code Layout to cover all architectural layers: `core/`, `api/middleware/`, `domain/`, `models/`, `repositories/`, `routers/`, `services/`, `queue/`, `vscode-extension/`, and all documentation files.

#### Deployment & Infrastructure
- **N-MED-06:** Increased Uvicorn worker count from `--workers 2` to `--workers 4` in `render.yaml` — prevents SSE streaming requests from starving health checks and webhook delivery under concurrent load.
- **N-LOW-02:** `ZERO_BUDGET_DEPLOYMENT.md` now includes a dedicated **Celery Worker Setup** section (Step 5) documenting Render Background Worker configuration for async history saving, email dispatch, and scheduled DB pruning.
- **N-MED-02:** `ZERO_BUDGET_DEPLOYMENT.md` updated to emphasize Upstash Redis as required (not optional) for correct multi-worker rate limiting.

#### Testing
- Fixed 3 stale test assertions that diverged from current domain values:
  - `test_free_quota_policy_modes`: Updated `cooldown` expectation from `5` → `0` (matches `conftest.py` `LIMIT_FREE_COOLDOWN=0` override).
  - `test_f04_4_pro_user_char_limit_allowed`: Updated `daily_limit` assertion to accept `-1` (unlimited sentinel, per FIX-R) alongside `≥ 1000`.
  - `test_verify_ruff_check`: Auto-fixed `UP041` (`asyncio.TimeoutError` → `TimeoutError`) via `ruff --fix`.

### Security & Architecture Audit Remediation (2026-07-04)

#### Critical Fixes
- **C-01/C-02:** Confirmed missing imports (`SUPABASE_ANON_KEY`, `get_http_client`) in `history.py` are present; unblocked failing test `test_stats_accessible_to_whitelisted_admin`
- **C-03:** `get_user_credits()` in `quota.py` migrated from raw `supabase_request()` to `subscription_repo.get_credits()` (ORM)
- **C-04:** `get_user_pro_status()` in `auth.py` migrated from raw `supabase_request()` to `subscription_repo.get_subscription()` (ORM) — eliminates one raw HTTP call per authenticated request

#### High Priority Fixes
- **H-01:** History pruning in `save_translation_background()` replaced O(N) REST scan loop with `translation_repo.prune_oldest()` — 2 SQL statements instead of N HTTP calls
- **H-02:** `get_today_usage_count()` fallback replaced `supabase_request_list()` (fetches all IDs) with `translation_repo.get_count_since()` (single `COUNT(*)`)
- **H-03:** Admin dashboard `model_calls` now read via `metrics.snapshot()` (Redis-aggregated) instead of in-memory singleton — fixes multi-worker Gunicorn undercounting
- **H-04:** Billing webhook task (`process_billing_webhook_task`) fully migrated from `supabase_request()` to `subscription_repo` ORM; added `update_by_razorpay_id()` repo method

#### Medium Priority Fixes
- **M-01:** `DELETE /account` now hard-deletes all user data (translations, API keys, subscription) via ORM repos before calling Supabase Auth admin delete — prevents orphaned data
- **M-02:** LLM stale-recovery cache in `ai.py` replaced `supabase_request_list()` with `translation_repo.get_history()` ORM call
- **M-03/M-04:** Auto-fixed 13× W293 trailing whitespace + 1× F541 spurious f-string via `ruff --fix`
- **M-05:** Fixed `AsyncSessionLocal` import in `quota.py` to go directly to `database_session` (avoids re-export chain circular import risk)

#### Repository Additions
- `subscription_repo.update_by_razorpay_id()` — ORM update by Razorpay subscription ID
- `subscription_repo.delete_by_email()` — ORM hard-delete for account deletion
- `translation_repo.delete_all_for_user()` — ORM hard-delete all translations for a user
- `api_key_repo.delete_all_for_user()` — ORM hard-delete all API keys for a user

#### Infrastructure & CI
- **L-01:** Added Python 3.13 to CI test matrix (matches local dev environment)
- **L-02:** Added Redis service to CI test job so Redis-backed features are tested, not just gracefully skipped
- **L-03:** Added `vscode-extension` CI job (TypeScript typecheck + lint)
- **L-04:** Added `healthcheck` to `worker` and `beat` Docker Compose services — dead workers are now detected and restarted automatically

### Features
- **Repository Semantic Search (Phase 4):** Completed backend integration for GitHub repository indexing and vector search using OpenAI embeddings and pgvector.
- **Language Support:** Added detection for Assembly, Verilog, Terraform, Julia, Nim, Zig, Groovy, Fortran, OCaml, and Erlang.

### API
- Added `Sunset: Fri, 01 Jan 2027 00:00:00 GMT` header to all legacy `/api/*` routes to formalized the deprecation timeline.

## [1.4.0] - 2026-06-12

### Landing Page (Phase 5)
- Implemented anonymous demo translate endpoint `POST /api/demo/translate` — rate-limited to 3 req/IP/day, no auth required, pre-cached sample translations for JS/TS/Python/Go/Rust/Java (P-demo)
- Added 8 demo endpoint tests covering all supported languages, fallback, mode validation, headers, and rate decrement tracking
- Added `CustomCursor` motion primitive — GSAP quickTo amber dot + spring-lag ring, expands on hover, disabled on touch + reduced-motion (Phase 5 custom cursor deliverable)
- Exported `CustomCursor` from `components/motion` barrel; integrated into `LandingExperience.tsx`
- Landing experience uses 9-scene `SceneOrchestrator` with WebGL particle canvas (OffscreenCanvas worker) and CSS fallback backdrop

### Testing
- Backend test suite now at **196 tests** (added 8 demo endpoint tests)

---

## [1.3.0] - 2026-06-12

### Security
- Added prompt injection sanitisation to `english-to-code` and `sync-english-to-code` endpoints (SEC-06/07)
- Fixed webhook body parsing order: signature verification now runs before JSON parsing (BACK-09)
- Added Razorpay webhook idempotency guard via Redis SET NX to prevent duplicate event processing (BACK-03)
- Removed `access_token` from Pydantic request bodies in billing; all auth is now header-only (BACK-06)
- Updated `.gitignore` to exclude `frontend/.env.local` from git history (SEC-01/02)

### Performance
- Fixed `is_token_pro()` HTTP client leak: shared singleton client replaces per-call `AsyncClient` (BACK-04)
- Fixed LLM client re-instantiation: `AsyncOpenAI` clients for Groq/DeepSeek are now module-level singletons initialized in `lifespan` (BACK-02)
- Fixed `asyncio.Lock` race condition on HTTP client singleton (ARCH-05)
- Reduced Pro status cache TTL to 30 seconds and bust cache immediately on successful payment (FRONT-08/ARCH-04)
- History pruning changed from O(N) individual deletes to a single DB-side `DELETE ... WHERE id IN (SELECT ...)` query (BACK-07)
- Added composite index on `translation_history(user_email, created_at DESC)` for 10–100× speedup on quota queries (P5)

### Architecture
- Replaced `sys.modules.get("main")` DI anti-pattern with FastAPI `app.state` and `Depends(get_cache)` (BACK-01/ARCH-01)
- Removed `WorkspaceProvider` double mount from root layout (was mounted in both root and dashboard layouts) (ARCH-06)
- Removed redundant client-side auth redirect from `DashboardLayout` (FOUC fix) — `proxy.ts` handles all auth (ARCH-02)
- Replaced `dangerouslySetInnerHTML` sidebar CSS with a proper CSS module (`dashboard/layout.css`) (ARCH-05)
- Changed `useSubscriptionStatus` from POST to GET for HTTP-cache compliance (P4)
- Landing page V1 bundle leak fixed with `next/dynamic` lazy imports behind the `NEXT_PUBLIC_LANDING_V2` flag (ARCH-03)
- Consolidated landing page: `index.html` archived as `.html.archived`; Next.js App Router is now the single canonical source (FRONT-07)

### Frontend
- Fixed `--font-mono` CSS token mismatch: was referencing undefined `--font-geist-mono` (DS-03)
- Fixed `--sidebar-primary` dark mode token to use amber brand color instead of blue (DS-04)
- Decomposed 1,391-line translate page into focused components and hooks (FRONT-01)
- Added per-route `loading.tsx` skeleton files for all 6 dashboard routes (FRONT-04)
- Added `ErrorBoundary` + `ErrorCard` component wrapping all dashboard route children (FRONT-03)
- Replaced `window.location.href` hard redirect in billing with `next/navigation` router (FRONT-05)
- Removed 106 lines of commented-out billing code (FRONT-06)
- Fixed Sentry `tunnelRoute` rewrite conflict in `next.config.ts` (INFRA-05)
- Added Monaco-shaped editor skeleton (`components/ui/monaco-skeleton.tsx`) for cold-start loading (P6)
- Added `prefers-reduced-motion` hard guarantee in `globals.css` (belt-and-suspenders)
- Moved `@types/three` from `dependencies` to `devDependencies` (PERF-05)

### Design System
- Split `globals.css` from a monolith into modular token files (`design/tokens/*.css`, `design/css/*.css`)
- Verified GSAP 3.15.0 license: all Club GSAP plugins (SplitText, DrawSVG, MorphSVG, ScrollSmoother) are free since GSAP 3.12 under the GSAP Standard License. Documented in `package.json` (API-02)

### Infrastructure
- Added Nginx HTTPS server block with HSTS (max-age=63072000), OCSP stapling, and TLS 1.2/1.3 (`nginx.conf`) (INFRA-01)
- Added Redis password authentication in `docker-compose.yml` (INFRA-02)
- Added container health checks for all services (frontend, backend, nginx, redis) (INFRA-03)
- Configured Gunicorn with 4 `UvicornWorker` instances for production throughput (INFRA-04)
- Added `/api/v1/` versioned route prefix; legacy `/api/` routes preserved with `Deprecation` response headers (API-01)
- DB migration: renamed `stripe_subscription_id` to `razorpay_subscription_id` (BACK-10)

### Testing
- Added `TestEnglishToCodeSanitisation` and `TestWebhookIdempotency` test classes in `test_validation.py` (TEST-03)
- Vitest test suite expanded to 41 tests: language detection (19), hooks data layer (16), MonacoSkeleton component (6)
- Added Firefox, Safari/WebKit, and Mobile (Pixel 7, iPhone 14) projects to Playwright matrix (TEST-02)
- Added full Axe accessibility audit Playwright spec (`e2e/accessibility.spec.ts`) targeting 0 critical violations (ACC-01–04)
- Added structured logging with `structlog` replacing f-string log calls (BACK-08)

### Backend test count: 188 passing

## [1.2.0] - 2026-05-14

### Added
- GitHub Gist Import — paste a public Gist URL to import code directly into the translator workspace.
- Transactional email service via Resend (welcome, subscription confirmation, milestone emails).
- PostHog product analytics integration in the frontend with custom event tracking.
- Sentry error monitoring for both frontend (client, server, edge configs) and backend.
- Upstash Redis caching with automatic LRU memory fallback when Redis is unavailable.
- Translation credits system with one-time Razorpay checkout purchase flow.
- `/api/metrics` and `/api/metrics/prometheus` observability endpoints with HTTP Basic Auth.
- Rate limiting middleware (15 requests/minute per IP) backed by Redis.
- File upload endpoint (`/api/upload-file`) with extension-based language detection.
- Forgot password page and auth middleware for protected routes.
- Skeleton loading states for Monaco Editor and dashboard components.
- Workspace context provider for scoping translations to team workspaces.
- SEO: dynamic OpenGraph images, `sitemap.ts`, and structured meta tags.

### Changed
- Updated `.env.example` with proper grouping, [REQUIRED]/[OPTIONAL] labels, and inline documentation.
- Corrected `FRONTEND_URL` default from port 5500 to 3000 (matching Next.js dev server).
- Fixed CI pipeline to use `GROQ_API_KEY` + `DEEPSEEK_API_KEY` instead of non-existent `GEMINI_API_KEY`.
- Cleaned up `.dockerignore` to exclude test artifacts, migration files, and stale references.
- Updated `.gitignore` to exclude `node_modules/`, `.next/`, `test-results/`, and `playwright-report/`.
- README fully rewritten to accurately reflect the Groq + DeepSeek tech stack, all features, and complete API surface.

### Fixed
- README incorrectly stated "Google Gemini 2.5 Flash" — the backend actually uses Groq and DeepSeek models.
- README environment variables table listed `GEMINI_API_KEY` which does not exist in the codebase.
- `.dockerignore` referenced deleted files (`implementation_plan_1`, `walkthrough_1`, `audit_report1`).
- CI Docker health check used wrong environment variable name.

## [1.1.0] - 2026-05-08

### Added
- Supabase migration v4 and v5 for API keys table and enhanced RLS policies.
- Security definer helper function for workspace lookups (resolves RLS infinite recursion).
- Playwright end-to-end test configuration and auth setup.
- Docker Compose service for local Redis.

## [1.0.0] - 2026-05-01

### Added
- Complete FastAPI backend with intelligent LLM routing using Groq (Llama-3.3) and DeepSeek V3/R1.
- Server-Sent Events (SSE) streaming for real-time translation feedback in the UI.
- Next.js frontend built with App Router, shadcn/ui components, and persistent next-themes support.
- Three specialized translation modes: Code → English, English → Code, and Code → Code.
- Supabase Authentication (Google + GitHub OAuth) and robust PostgreSQL integration for user profiles and history.
- Razorpay billing portal with automated webhooks, subscription gating, and Pro-tier functionality.
- Team Workspaces for collaborative sharing of translation context and custom coding standards.
- Production-ready Docker multi-stage build orchestration and NGINX reverse proxy configuration.
- Comprehensive suite of 50+ Pytest tests validating core endpoints, cache performance, and AI fallback logic.
- Automated GitHub Actions CI/CD pipeline enforcing parallel backend tests, Python linters, and strict Next.js TypeScript compilation.
