# Project Rules: Anuvaad V2

## Executive Mandate & V2 Guardrails (Non-Negotiable)

Anuvaad V2 is a **lightweight, calm, 3-page editorial web app** for kids (8–15), students, and non-coders. Every future change MUST strictly preserve these invariants:

1. **3-Page Layout Only**:
   - `/` — Editorial Homepage with live interactive two-way playground
   - `/dashboard/translate` — Two-pane Studio (`/dashboard` redirects here)
   - `/dashboard/history` — Saved Explanations list (plus `/signin` and `/share/[id]`)
   - **DO NOT** re-add multi-section sidebars, dashboard overview skeletons, PR Review, Team Workspaces, RBAC, BYOK Vault, Offline AST X-Ray, CS Audit mode, or enterprise cockpit UI.

2. **Editorial Design System & Typography**:
   - Warm paper canvas `#FAF8F4`, card surface `#FFFFFF`, warm surface `#F3EFE7`, ink `#18181B`, muted ink `#4B5563`, hairline border `#E6E1D8`, primary accent `#2D4BFF`, terracotta `#C25934`, sage `#2E6F5E`.
   - Fonts via `next/font/google`: `Newsreader` (serif display), `Figtree` (sans UI), `JetBrains Mono` (code), `Caveat` (doodle notes).
   - Pure inline SVG doodles with lightweight CSS `@keyframes` (`prefers-reduced-motion` respected).
   - Calm inline `NoticeCard` (`#F3EFE7` / `#E6E1D8` / `#C25934`) for errors instead of harsh red error toasts.

3. **Zero Heavy Client Bundles**:
   - Use lightweight native `<textarea>` editors.
   - **NEVER** re-add `@monaco-editor/react`, `@babel/*`, `framer-motion`, `posthog-js`, `@sentry/nextjs`, `cmdk`, or `canvas-confetti`.

4. **Zero Billing, Pricing, or Pro-Plan Gating**:
   - **ZERO** Stripe, Razorpay, subscriptions, pricing pages, upgrade modals, or `"Daily limit loading"` counters in the UI.
   - Backend uses a single generous free anti-abuse rate limit (`app/core/quota.py`).
   - `ENABLE_ENTERPRISE_ROUTERS=false` by default in `app/main.py`.

5. **4-Provider Free-Tier AI Failover**:
   - Order in `app/services/ai/completion.py` & `streaming.py`:
     1. Groq (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`)
     2. Google Gemini (`gemini-3.5-flash-lite`)
     3. NVIDIA NIM (`nvidia/nemotron-3.5-lightning-30b-a3b` via `https://integrate.api.nvidia.com/v1`)
     4. OpenRouter (`openrouter/free`)
   - Provider HTTP errors (`401`/`403`/`404`/`410`/`429`/`5xx`) must log a warning and fall through cleanly to the next provider.

6. **ZDR, AST Validation & Default History**:
   - Never commit or log API keys, secrets, or raw user code (`_clean_env` in `app/core/config.py` strips stray quotes/whitespace).
   - Validate generated code syntax via `app/services/ast_parser.py` (`asyncio.to_thread`).
   - Signed-in users get Cloud AI explanations and automatic history persistence by default (`app/repositories/privacy.py`).

7. **Testing & Build Gates**:
   - Run `python -m pytest -q` (with `ENABLE_ENTERPRISE_ROUTERS=false` by default).
   - Run `npm run typecheck` and `npm run build` in `frontend/` and confirm exit code `0`.
