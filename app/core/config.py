"""
app/core/config.py — Application settings.

Single responsibility: load and expose configuration constants.
  • Logging setup  → app/core/logging.py
  • HTTP client    → app/core/http_client.py
  • Metrics        → app/core/metrics.py

Backward-compatible re-exports are kept at the bottom so that any existing
`from app.core.config import logger / get_http_client / metrics` still works.
"""

import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI

load_dotenv()


def _clean_env(name: str, default: str = "") -> str:
    """Read an environment variable and strip surrounding quotes and whitespace."""
    return os.getenv(name, default).strip().strip('"').strip("'").strip()


# ── ENVIRONMENT ──
ENV: str = os.getenv("ENV", "development").lower()
_is_production: bool = ENV == "production"
IS_PRODUCTION: bool = _is_production

# ── FRONTEND ──
FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3000").rstrip("/")
GITHUB_REPO_URL: str = os.getenv("GITHUB_REPO_URL", "https://github.com/tarunvamsivaka/Anuvaad")

# ── LLM ──
LLM_TIMEOUT: int = 60

# ── UPLOAD LIMITS ──
FREE_MAX_FILE_SIZE: int = 50 * 1024  # 50 KB
PRO_MAX_FILE_SIZE: int = 200 * 1024  # 200 KB

# ── HISTORY PRUNING LIMITS (single source of truth — Arch#2.8) ──
HISTORY_LIMIT_PRO: int = int(os.getenv("HISTORY_LIMIT_PRO", "1000"))
HISTORY_LIMIT_FREE: int = int(os.getenv("HISTORY_LIMIT_FREE", "100"))

# ── GIST ──
GIST_MAX_SIZE: int = 50 * 1024

# ── EXTENSION → LANGUAGE MAP (Arch#2.9: single definition) ──
EXTENSION_TO_LANGUAGE: dict[str, str] = {
    ".py": "python",
    ".js": "javascript",
    ".ts": "typescript",
    ".jsx": "javascript",
    ".tsx": "typescript",
    ".java": "java",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".cxx": "cpp",
    ".rs": "rust",
    ".go": "go",
    ".c": "c",
    ".cs": "csharp",
    ".rb": "ruby",
    ".php": "php",
    ".kt": "kotlin",
    ".swift": "swift",
    ".r": "r",
    ".sh": "bash",
    ".sql": "sql",
    ".html": "html",
    ".css": "css",
    ".scala": "scala",
    ".m": "objective-c",
    ".mm": "objective-c",
    ".dart": "dart",
    ".lua": "lua",
    ".ex": "elixir",
    ".exs": "elixir",
    ".clj": "clojure",
    ".cljs": "clojure",
    ".zig": "zig",
    ".hs": "haskell",
    ".ml": "ocaml",
    ".mli": "ocaml",
    ".erl": "erlang",
    ".perl": "perl",
    ".pl": "perl",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".json": "json",
    ".xml": "xml",
    ".md": "markdown",
    ".vue": "vue",
    ".svelte": "svelte",
}
ALLOWED_EXTENSIONS: frozenset[str] = frozenset(EXTENSION_TO_LANGUAGE.keys())

# ── API KEYS & SERVICE CREDENTIALS ──
CEREBRAS_API_KEY: str = os.getenv("CEREBRAS_API_KEY", "")
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
DEEPSEEK_API_KEY: str = os.getenv("DEEPSEEK_API_KEY", "")
OPENROUTER_API_KEY: str = os.getenv("OPENROUTER_API_KEY", "")
NVIDIA_API_KEY: str = os.getenv("NVIDIA_API_KEY", "")
ENABLE_BILLING: bool = os.getenv("ENABLE_BILLING", "false").lower() in ("true", "1", "yes")
RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "")
RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "")
STRIPE_SECRET_KEY: str = os.getenv("STRIPE_SECRET_KEY", "")
STRIPE_WEBHOOK_SECRET: str = os.getenv("STRIPE_WEBHOOK_SECRET", "")
STRIPE_PRICE_ID_PRO: str = os.getenv("STRIPE_PRICE_ID_PRO", "price_anuvaad_pro_monthly")
SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
DATABASE_URL: str = _clean_env("DATABASE_URL")

# PERF-01: Supabase PgBouncer connection pooler URL (port 6543 vs 5432).
# Use this URL for SQLAlchemy in production to cap connections across all Gunicorn workers.
# Get from: Supabase Dashboard → Project Settings → Database → Connection Pooling → URI
# Format: postgresql://postgres.[project-ref]:[password]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres
#
# If not set, falls back to DATABASE_URL (direct connection — fine for dev/single-worker).
DATABASE_POOL_URL: str = _clean_env("DATABASE_POOL_URL") or DATABASE_URL
REDIS_URL: str = _clean_env("REDIS_URL")

RESEND_API_KEY: str = os.getenv("RESEND_API_KEY", "")
SENTRY_DSN: str = os.getenv("SENTRY_DSN", "")
METRICS_USERNAME: str = os.getenv("METRICS_USERNAME", "")
METRICS_PASSWORD: str = os.getenv("METRICS_PASSWORD", "")

# FIX-04 (P0-04): Supabase JWT secret for local JWT verification (zero HTTP round-trips).
# Found in: Supabase Dashboard → Settings → API → JWT Settings → JWT Secret
SUPABASE_JWT_SECRET: str = _clean_env("SUPABASE_JWT_SECRET")

# ── SECURITY — ENCRYPTION & JWT ──
# FIX-01 (P0-01): Fernet key used to encrypt GitHub OAuth tokens at rest.
# For key rotation without downtime, use TOKEN_ENCRYPTION_KEYS (comma-separated,
# newest key first).  Falls back to TOKEN_ENCRYPTION_KEY for backwards-compat.
# Generate a new key: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
_token_enc_env = _clean_env("TOKEN_ENCRYPTION_KEY")
if not _token_enc_env and SUPABASE_JWT_SECRET:
    import base64
    import hashlib

    # Deterministic 32-byte urlsafe-base64 Fernet key derived from SUPABASE_JWT_SECRET
    _token_enc_env = base64.urlsafe_b64encode(
        hashlib.sha256((SUPABASE_JWT_SECRET + ":anuvaad_token_encryption").encode()).digest()
    ).decode()
TOKEN_ENCRYPTION_KEY: str = _token_enc_env

# Backwards-compat: fallback to TOKEN_ENCRYPTION_KEY if HISTORY_ENCRYPTION_KEYS is not explicitly provided
HISTORY_ENCRYPTION_KEYS: str = _clean_env("HISTORY_ENCRYPTION_KEYS") or TOKEN_ENCRYPTION_KEY

# SEC-04: Derive isolated AUDIT_HMAC_KEY if not explicitly set, without reusing TOKEN_ENCRYPTION_KEY directly
_audit_hmac_env = os.getenv("AUDIT_HMAC_KEY", "")
if not _audit_hmac_env and TOKEN_ENCRYPTION_KEY:
    import hashlib

    _audit_hmac_env = hashlib.sha256((TOKEN_ENCRYPTION_KEY + ":anuvaad_audit_receipt_salt").encode()).hexdigest()
AUDIT_HMAC_KEY: str = _audit_hmac_env


# ── PRE-PARSED EMAIL SETS (H-7: parsed once at startup, O(1) lookups) ──
ADMIN_EMAILS: frozenset[str] = frozenset(
    e.strip().lower() for e in os.getenv("ADMIN_USERS", "").split(",") if e.strip()
)
TRUSTED_EMAILS: frozenset[str] = frozenset(
    e.strip().lower() for e in os.getenv("TRUSTED_USERS", "").split(",") if e.strip()
)


# ── BACKGROUND EXECUTION & CELERY (Phase 1 Rightsizing) ──
USE_CELERY: bool = os.getenv("USE_CELERY", "false").lower() in ("true", "1", "yes")
CRON_SECRET: str = os.getenv("CRON_SECRET", "")
WEB_CONCURRENCY: int = int(os.getenv("WEB_CONCURRENCY", "4"))
MAX_CONCURRENT_STREAMS: int = int(os.getenv("MAX_CONCURRENT_STREAMS", "16"))
# Partition concurrency across Uvicorn workers so total container streams strictly stay within MAX_CONCURRENT_STREAMS
WORKER_CONCURRENT_STREAMS: int = max(1, MAX_CONCURRENT_STREAMS // max(1, WEB_CONCURRENCY))
STREAM_ACQUIRE_TIMEOUT: float = float(os.getenv("STREAM_ACQUIRE_TIMEOUT", "5.0"))
IVFFLAT_PROBES: int = int(os.getenv("IVFFLAT_PROBES", "10"))


# ── LIFESPAN (HTTP client teardown — delegates to http_client module) ──


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Base lifespan: close HTTP client pool on shutdown."""
    yield
    from app.core.http_client import close_all_clients

    await close_all_clients()


# ── BACKWARD-COMPATIBLE RE-EXPORTS ──
# All existing `from app.core.config import logger / get_http_client / metrics` still work.

from app.core.http_client import get_http_client  # noqa: E402
from app.core.logging import get_logger, logger  # noqa: E402
from app.core.metrics import MetricsCollector, metrics  # noqa: E402
