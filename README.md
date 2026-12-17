# Anuvaad

**Understand any code. Rewrite it in plain English.**

Anuvaad is a simple, free web app built for **curious kids (8–15), students, and non-coders**. Paste any code—especially AI-generated snippets from ChatGPT, Gemini, or Claude—read what it does in calm, jargon-free English, edit the English directly, and watch the code update itself automatically.

**Live App:** [https://getanuvaad.vercel.app](https://getanuvaad.vercel.app)

---

## How It Works

1. **Paste any code** — Drop in Python, JavaScript, HTML, or homework snippets.
2. **Read it in plain English** — Choose **Simple (Age 10+)** for everyday language or **Student** for structured step-by-step logic.
3. **Edit English, update code** — Change a sentence on the right and click **Update Code** to rewrite the code automatically.
4. **Auto-saved for signed-in users** — Every run is saved to your **Saved Explanations** list so you can reopen it anytime.

---

## 3-Page Architecture

- **`/` (Home):** Editorial landing page with a live interactive two-way playground, kid-friendly presets (*Game Score*, *Birthday Days*, *Password Check*), and 1-click magic edits.
- **`/dashboard/translate` (Studio):** Distraction-free two-pane workspace (`Your Code` ↔ `Plain English`) powered by the shared `useTranslationWorkbench` hook, with auto language detection and automatic history saving.
- **`/dashboard/history` (Saved):** Searchable list of saved explanations with **Open in Studio** and **Delete**.

---

## 4-Provider Free-Tier AI Failover & V2.1.1 Architecture

Anuvaad routes requests across four free-tier OpenAI-compatible providers in sequence, automatically falling through on any rate limit, provider error, or truncated JSON response:

1. **Groq** (`openai/gpt-oss-20b` fast path / `openai/gpt-oss-120b`)
2. **Google Gemini** (`gemini-3.5-flash-lite`) — **automatically prioritized first for heavy code** (`>90` lines or `>3500` chars)
3. **NVIDIA NIM** (`nvidia/nemotron-3.5-lightning-30b-a3b`)
4. **OpenRouter** (`openrouter/free`)

- **Truncated-JSON Salvage & `v2.2` Cache Hygiene:** Incomplete JSON responses automatically fail over to the next provider, with `json.JSONDecoder().raw_decode()` salvaging completed blocks as a last resort without polluting the `v2.2` Redis cache.
- **Hardened Security Headers & ZDR:** Strict CSP/COOP headers (`frontend/next.config.ts` and `app/api/middleware/security_headers.py`), Tree-sitter AST validation (`app/services/ast_parser.py`), and volatile RAM streaming without raw-code disk logging.
- **Keep-Warm:** `cron-job.org` 10-minute keep-warm ping against `/health/live` keeps the Render free-tier instance responsive.

---

## Local Setup

### 1. Backend (FastAPI + Python 3.11–3.13)

```bash
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create a local `.env` (gitignored) with your keys:

```env
GROQ_API_KEY=your_groq_key
GEMINI_API_KEY=your_gemini_key
NVIDIA_API_KEY=your_nvidia_key
OPENROUTER_API_KEY=your_openrouter_key
ENABLE_ENTERPRISE_ROUTERS=false
```

Start the API server:

```bash
uvicorn main:app --reload --port 8000
```

### 2. Frontend (Next.js 16 + React 19 + Tailwind CSS v4)

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Verification

```bash
# Backend tests
python -m pytest -q

# Frontend typecheck & production build
cd frontend
npm run typecheck
npm run build
```

---

## License

MIT — see [LICENSE](LICENSE).
