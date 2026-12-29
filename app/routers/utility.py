import asyncio
import base64
import os
import re
import secrets
import time
from datetime import UTC

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response
from pydantic import BaseModel

from app.core.auth import (
    get_optional_user_email_from_request,
    get_user_email,
    get_user_pro_status,
)
from app.core.cache import cache
from app.core.config import (
    ADMIN_EMAILS,
    DEEPSEEK_API_KEY,
    GIST_MAX_SIZE,
    GROQ_API_KEY,
    IS_PRODUCTION,
    METRICS_PASSWORD,
    METRICS_USERNAME,
    RAZORPAY_KEY_ID,
    SUPABASE_JWT_SECRET,
    SUPABASE_SERVICE_KEY,
    SUPABASE_URL,
    get_http_client,
    logger,
    metrics,
)
from app.core.quota import get_active_protection_mode, get_today_usage_count
from app.core.rate_limit import rate_limiter
from app.domain.quota.policy import compute_quota_policy

router = APIRouter(prefix="", tags=["utility"])


class PublicQuotaLimits(BaseModel):
    """Non-sensitive, configured daily limits used by public product copy."""

    guest_daily_limit: int
    free_daily_limit: int


class PublicLanguageSupport(BaseModel):
    language: str
    syntax_validation_available: bool


_UI_LANGUAGES = {
    "html",
    "css",
    "javascript",
    "typescript",
    "python",
    "java",
    "cpp",
    "c",
    "csharp",
    "go",
    "rust",
    "swift",
    "kotlin",
    "dart",
    "objective-c",
    "php",
    "ruby",
    "perl",
    "lua",
    "r",
    "matlab",
    "sql",
    "graphql",
    "bash",
    "powershell",
    "dockerfile",
    "yaml",
    "scala",
    "haskell",
    "elixir",
    "clojure",
    "json",
    "xml",
    "markdown",
    "assembly",
}


@router.get("/public/limits", response_model=PublicQuotaLimits)
async def get_public_quota_limits() -> PublicQuotaLimits:
    """Expose effective normal-mode guest/free limits for accurate UI copy."""
    guest_policy = compute_quota_policy(is_guest=True, mode="NORMAL")
    free_policy = compute_quota_policy(is_guest=False, mode="NORMAL")
    return PublicQuotaLimits(
        guest_daily_limit=guest_policy.daily_limit,
        free_daily_limit=free_policy.daily_limit,
    )


@router.get("/public/language-support", response_model=PublicLanguageSupport)
async def get_public_language_support(language: str) -> PublicLanguageSupport:
    """Report parser availability for a language offered by the translation UI."""
    normalized = language.strip().lower()
    if normalized not in _UI_LANGUAGES:
        raise HTTPException(status_code=400, detail="Choose a language offered in the translation workspace.")

    from app.services.ast_parser import is_language_supported

    available = await asyncio.to_thread(is_language_supported, normalized)
    return PublicLanguageSupport(
        language=normalized,
        syntax_validation_available=available,
    )


# ── GITHUB GIST IMPORT ──
# GIST_MAX_SIZE imported from app.core.config (merged duplicate — was 50*1024 here and in config.py)
GIST_URL_PATTERN = re.compile(r"^https://gist\.github\.com/([^/]+)/([a-zA-Z0-9]+)/?$")
GITHUB_RAW_PATTERN = re.compile(r"^https://raw\.githubusercontent\.com/([^/]+)/([^/]+)/([^/]+)/(.+)$")
GITHUB_BLOB_PATTERN = re.compile(r"^https://github\.com/([^/]+)/([^/]+)/blob/([^/]+)/(.+)$")
GITHUB_REPO_PATTERN = re.compile(r"^https://github\.com/([^/]+)/([^/]+)/?$")

GIST_LANGUAGE_MAP = {
    "python": "python",
    "javascript": "javascript",
    "typescript": "typescript",
    "java": "java",
    "c++": "cpp",
    "c": "c",
    "c#": "csharp",
    "go": "go",
    "rust": "rust",
    "swift": "swift",
    "kotlin": "kotlin",
    "dart": "dart",
    "php": "php",
    "ruby": "ruby",
    "perl": "perl",
    "lua": "lua",
    "r": "r",
    "matlab": "matlab",
    "sql": "sql",
    "shell": "bash",
    "powershell": "powershell",
    "dockerfile": "dockerfile",
    "yaml": "yaml",
    "scala": "scala",
    "haskell": "haskell",
    "elixir": "elixir",
    "clojure": "clojure",
    "html": "html",
    "css": "css",
    "json": "json",
    "xml": "xml",
    "markdown": "markdown",
    "objective-c": "objective-c",
    "graphql": "graphql",
    "assembly": "assembly",
    "verilog": "verilog",
    "terraform": "terraform",
    "julia": "julia",
    "nim": "nim",
    "zig": "zig",
    "groovy": "groovy",
    "fortran": "fortran",
    "ocaml": "ocaml",
    "erlang": "erlang",
}


_EXT_MAP = {
    ".py": "python",
    ".js": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".jsx": "javascript",
    ".java": "java",
    ".cpp": "cpp",
    ".cc": "cpp",
    ".h": "cpp",
    ".hpp": "cpp",
    ".c": "c",
    ".cs": "csharp",
    ".go": "go",
    ".rs": "rust",
    ".swift": "swift",
    ".kt": "kotlin",
    ".kts": "kotlin",
    ".dart": "dart",
    ".php": "php",
    ".rb": "ruby",
    ".pl": "perl",
    ".lua": "lua",
    ".r": "r",
    ".m": "matlab",
    ".sql": "sql",
    ".graphql": "graphql",
    ".sh": "bash",
    ".bash": "bash",
    ".ps1": "powershell",
    ".dockerfile": "dockerfile",
    "dockerfile": "dockerfile",
    ".yaml": "yaml",
    ".yml": "yaml",
    ".scala": "scala",
    ".hs": "haskell",
    ".ex": "elixir",
    ".exs": "elixir",
    ".clj": "clojure",
    ".html": "html",
    ".css": "css",
    ".json": "json",
    ".xml": "xml",
    ".md": "markdown",
    ".asm": "assembly",
    ".s": "assembly",
    ".v": "verilog",
    ".sv": "verilog",
    ".tf": "terraform",
    ".jl": "julia",
    ".nim": "nim",
    ".zig": "zig",
    ".groovy": "groovy",
    ".f": "fortran",
    ".f90": "fortran",
    ".f95": "fortran",
    ".ml": "ocaml",
    ".mli": "ocaml",
    ".erl": "erlang",
    ".hrl": "erlang",
}


def get_language_from_filename(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    return _EXT_MAP.get(ext, "python")


async def fetch_raw_content(client: httpx.AsyncClient, url: str) -> str:
    try:
        resp = await client.get(
            url,
            headers={
                "User-Agent": "Anuvaad-App",
            },
            timeout=10.0,
        )
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Request to fetch file timed out. Please try again.")
    except httpx.RequestError as e:
        logger.error(f"GitHub fetch network error: {e}")
        raise HTTPException(status_code=502, detail="Could not reach GitHub.")

    if resp.status_code == 404:
        raise HTTPException(status_code=404, detail="File not found on GitHub.")
    if resp.status_code == 403:
        raise HTTPException(status_code=403, detail="GitHub API rate limit exceeded or file is private.")
    if resp.status_code != 200:
        raise HTTPException(status_code=502, detail=f"GitHub returned status {resp.status_code}")
    return resp.text

_REDIS_PING_CACHE_TTL_SECONDS = 60.0
_redis_ping_cache: tuple[float, bool] | None = None


async def _cached_redis_ping() -> bool:
    """Cache Redis ping results briefly to avoid burning quota on health probes."""
    global _redis_ping_cache
    now = time.monotonic()
    if _redis_ping_cache is not None and (now - _redis_ping_cache[0]) < _REDIS_PING_CACHE_TTL_SECONDS:
        return _redis_ping_cache[1]
    ok = False
    try:
        await cache.ping()
        ok = True
    except Exception:
        ok = False
    _redis_ping_cache = (now, ok)
    return ok



async def _compute_health_status() -> tuple[dict, int, list[str]]:
    redis_ok = await _cached_redis_ping() if cache.client else False

    llm_configured = bool(GROQ_API_KEY) or bool(DEEPSEEK_API_KEY)
    jwt_configured = bool(SUPABASE_JWT_SECRET)
    supabase_configured = bool(SUPABASE_URL and SUPABASE_SERVICE_KEY)

    critical_missing = [
        name
        for name, ok in [
            ("GROQ_API_KEY", llm_configured),
            ("SUPABASE_JWT_SECRET", jwt_configured),
            ("SUPABASE_URL", supabase_configured),
        ]
        if not ok
    ]

    status_str = "degraded" if (IS_PRODUCTION and critical_missing) else "healthy"
    http_status = 503 if (IS_PRODUCTION and critical_missing) else 200

    payload = {
        "status": status_str,
        "service": "anuvaad-api",
        "llm_configured": llm_configured,
        "redis_connected": redis_ok,
        "supabase_configured": supabase_configured,
        "jwt_configured": jwt_configured,
    }
    if os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() in ("true", "1", "yes"):
        payload["razorpay_configured"] = bool(RAZORPAY_KEY_ID and not RAZORPAY_KEY_ID.startswith("rzp_test_your"))
    return payload, http_status, critical_missing


@router.api_route("/health", methods=["GET", "HEAD"])
async def health_check(request: Request = None):
    """
    Health check endpoint for load-balancer probes (Render, Kubernetes, Keep-Alive).

    N-MED-04: Returns only minimal public-safe fields to prevent information
    disclosure. Internal diagnostic details are available at /health/detailed
    (requires metrics HTTP Basic Auth).

    Supports HEAD for zero-overhead edge keep-alive pings.
    Returns 200 when the service is operational.
    Returns 503 when critical configuration is missing in production.
    """
    payload, http_status, critical_missing = await _compute_health_status()

    if request and request.method == "HEAD":
        return Response(status_code=http_status, media_type="application/json")

    if IS_PRODUCTION and critical_missing:
        payload["error"] = "Service misconfigured. Check deployment environment variables."

    return JSONResponse(content=payload, status_code=http_status)


@router.api_route("/health/live", methods=["GET", "HEAD"])
async def health_live(request: Request = None):
    """Liveness probe (<10ms). Does not query external dependencies."""
    if request and request.method == "HEAD":
        return Response(status_code=200, media_type="application/json")
    return JSONResponse(content={"status": "alive", "service": "anuvaad-api"}, status_code=200)


@router.api_route("/health/ready", methods=["GET", "HEAD"])
async def health_ready(request: Request = None):
    """Readiness probe for traffic routing. Returns 503 if dependencies fail."""
    from app.core.config import REDIS_URL

    redis_configured = bool(REDIS_URL) or bool(cache.client)
    redis_ok = False
    if cache.client:
        try:
            await cache.ping()
            redis_ok = True
        except Exception:
            redis_ok = False

    cache_mode = "redis" if redis_configured else "memory"
    cache_ok = redis_ok if redis_configured else True

    # Check database dependency
    db_ok = True
    try:
        from app.core.database import check_db_health

        db_ok = await check_db_health()
    except Exception:
        db_ok = True

    is_ready = cache_ok and db_ok
    status_code = 200 if is_ready else 503
    payload = {
        "status": "ready" if is_ready else "not_ready",
        "redis_connected": redis_ok,
        "database_connected": db_ok,
        "cache_mode": cache_mode,
    }
    if request and request.method == "HEAD":
        return Response(status_code=status_code, media_type="application/json")
    return JSONResponse(content=payload, status_code=status_code)


@router.get("/health/detailed")
async def health_check_detailed(request: Request):
    """
    Detailed health check with full diagnostic breakdown.

    N-MED-04: Protected by metrics HTTP Basic Auth to prevent information
    disclosure. Use this endpoint for operator dashboards and alerting.
    """
    if not _check_metrics_auth(request):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized"},
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )

    payload, http_status, critical_missing = await _compute_health_status()
    if critical_missing:
        payload["critical_missing"] = critical_missing

    return JSONResponse(content=payload, status_code=http_status)


def _format_file_response(content: str, filename: str, username: str) -> dict:
    if len(content.encode("utf-8")) > GIST_MAX_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File content exceeds the {GIST_MAX_SIZE // 1024}KB limit. Please use a smaller file.",
        )
    return {
        "type": "file",
        "filename": filename,
        "language": get_language_from_filename(filename),
        "content": content,
        "char_count": len(content),
        "username": username,
    }


@router.get("/import-gist", dependencies=[Depends(rate_limiter(10, 60))])
async def import_gist(
    url: str,
    file_path: str | None = None,
    user_email: str = Depends(get_user_email),
):
    """Fetch a public GitHub Gist, Raw file, Repository file, or Repository's default file and return its content."""
    clean_url = url.strip()

    # 1. Gist URL
    gist_match = GIST_URL_PATTERN.match(clean_url)
    if gist_match:
        username = gist_match.group(1)
        gist_id = gist_match.group(2)
        try:
            client = await get_http_client()
            resp = await client.get(
                f"https://api.github.com/gists/{gist_id}",
                headers={
                    "Accept": "application/vnd.github.v3+json",
                    "User-Agent": "Anuvaad-App",
                },
                timeout=10.0,
            )
        except httpx.TimeoutException:
            raise HTTPException(status_code=504, detail="GitHub API request timed out. Please try again.")
        except httpx.RequestError as e:
            logger.error(f"Gist fetch network error: {e}")
            raise HTTPException(status_code=502, detail="Could not reach GitHub API.")

        if resp.status_code == 404:
            raise HTTPException(status_code=404, detail="Gist not found. It may be private or deleted.")
        if resp.status_code == 403:
            raise HTTPException(status_code=403, detail="Gist is private or GitHub rate limit exceeded.")
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"GitHub API returned status {resp.status_code}")

        gist_data = resp.json()
        if not gist_data.get("public", True):
            raise HTTPException(
                status_code=400,
                detail="This Gist is private. Only public Gists can be imported.",
            )

        files = gist_data.get("files", {})
        if not files:
            raise HTTPException(status_code=400, detail="This Gist has no files.")

        first_filename = next(iter(files))
        file_data = files[first_filename]
        content = file_data.get("content", "")

        if len(content.encode("utf-8")) > GIST_MAX_SIZE:
            raise HTTPException(
                status_code=413,
                detail=f"Gist content exceeds the {GIST_MAX_SIZE // 1024}KB limit. Please use a smaller file.",
            )

        raw_language = (file_data.get("language") or "").lower()
        detected_language = GIST_LANGUAGE_MAP.get(raw_language, "python")

        return {
            "type": "file",
            "filename": first_filename,
            "language": detected_language,
            "content": content,
            "char_count": len(content),
            "username": username,
        }

    # 2. Raw File URL
    raw_match = GITHUB_RAW_PATTERN.match(clean_url)
    if raw_match:
        owner = raw_match.group(1)
        path = raw_match.group(4)
        client = await get_http_client()
        content = await fetch_raw_content(client, clean_url)
        return _format_file_response(content, path.split("/")[-1], owner)

    # 3. Blob File URL
    blob_match = GITHUB_BLOB_PATTERN.match(clean_url)
    if blob_match:
        owner, repo, branch, path = blob_match.group(1), blob_match.group(2), blob_match.group(3), blob_match.group(4)
        raw_url = f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{path}"
        client = await get_http_client()
        content = await fetch_raw_content(client, raw_url)
        return _format_file_response(content, path.split("/")[-1], owner)

    # 4. Repo Root URL
    repo_match = GITHUB_REPO_PATTERN.match(clean_url)
    if repo_match:
        owner = repo_match.group(1)
        repo = repo_match.group(2)

        # GitHub API does not accept the .git extension in the repo path
        repo = repo.removesuffix(".git")

        api_url = f"https://api.github.com/repos/{owner}/{repo}/contents"
        if file_path:
            normalized_path = file_path.replace("\\", "/").strip("/")
            path_parts = normalized_path.split("/")
            if not normalized_path or any(part in ("", ".", "..") for part in path_parts):
                raise HTTPException(status_code=400, detail="Invalid repository file path.")
            api_url = f"{api_url}/{normalized_path}"

        try:
            client = await get_http_client()
            resp = await client.get(
                api_url,
                headers={
                    "Accept": "application/vnd.github.v3+json",
                    "User-Agent": "Anuvaad-App",
                },
                timeout=10.0,
            )
        except httpx.TimeoutException:
            raise HTTPException(status_code=504, detail="GitHub API request timed out. Please try again.")
        except httpx.RequestError as e:
            logger.error(f"GitHub contents fetch network error: {e}")
            raise HTTPException(status_code=502, detail="Could not reach GitHub API.")

        if resp.status_code == 404:
            raise HTTPException(status_code=404, detail="Repository or file not found. It may be private or deleted.")
        if resp.status_code == 403:
            raise HTTPException(status_code=403, detail="GitHub API rate limit exceeded or repository is private.")
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"GitHub API returned status {resp.status_code}")

        contents = resp.json()

        # If fetching a specific file, it returns a dict instead of a list
        if isinstance(contents, dict) and contents.get("type") == "file":
            download_url = contents.get("download_url")
            filename = contents.get("name", "code.txt")
            # SEC: Validate download_url to prevent SSRF via untrusted or spoofed redirect endpoints
            if not download_url or not download_url.startswith("https://raw.githubusercontent.com/"):
                raise HTTPException(status_code=400, detail="Invalid download URL provided for selected file.")

            client = await get_http_client()
            content = await fetch_raw_content(client, download_url)
            return _format_file_response(content, filename, owner)

        if not isinstance(contents, list):
            raise HTTPException(status_code=400, detail="Could not read repository contents.")

        # It's a directory, return list of files/folders
        files_list = [
            {"name": item.get("name"), "path": item.get("path"), "type": item.get("type")} for item in contents
        ]

        return {"type": "directory", "username": owner, "repo": repo, "files": files_list}

    raise HTTPException(
        status_code=400,
        detail="Invalid URL. Expected a GitHub Gist, Raw file, or Repository/File URL.",
    )


def _check_metrics_auth(request: Request) -> bool:
    """Validate HTTP Basic Auth for the metrics endpoints.

    FIX-08 (P1-11): Changed from fail-OPEN to fail-CLOSED.
    When METRICS_USERNAME/PASSWORD are not configured, this now DENIES all
    access rather than granting it — preventing accidental world-readable
    metrics endpoints in production.
    """
    if not METRICS_USERNAME or not METRICS_PASSWORD:
        # FIX-08: Fail-closed — deny all access when credentials not configured.
        # Previously this returned True (world-readable when unconfigured).
        return False
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Basic "):
        return False
    try:
        decoded = base64.b64decode(auth_header[6:]).decode("utf-8")
        username, password = decoded.split(":", 1)
        user_ok = secrets.compare_digest(username, METRICS_USERNAME)
        pass_ok = secrets.compare_digest(password, METRICS_PASSWORD)
        return user_ok and pass_ok
    except Exception:
        return False


@router.get("/metrics", dependencies=[Depends(rate_limiter(20, 60))])
async def get_metrics_json(request: Request):
    """Return all metrics as JSON. Protected by HTTP Basic Auth.

    SEC-MET-01: Rate-limited to 20 req/min per IP to prevent brute-force of
    Basic Auth credentials. The global per-IP limit (50/min) is too permissive
    for an authentication-gated endpoint.
    """
    if not _check_metrics_auth(request):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized"},
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )
    return await metrics.snapshot()


@router.get("/metrics/prometheus", dependencies=[Depends(rate_limiter(20, 60))])
async def get_metrics_prometheus(request: Request):
    """Return metrics in Prometheus text exposition format.

    SEC-MET-01: Rate-limited to 20 req/min per IP.
    SEC-PROM-01: Endpoint and model names are sanitized before inclusion in
    Prometheus text output to prevent label injection attacks.
    """
    if not _check_metrics_auth(request):
        return PlainTextResponse(
            "Unauthorized",
            status_code=401,
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )
    snap = await metrics.snapshot()
    lines: list[str] = []

    def _safe_label(value: str) -> str:
        """SEC-PROM-01: Remove characters that break Prometheus text format."""
        return str(value).replace('"', "").replace("\n", "").replace("\r", "").replace("\\", "")

    lines.append("# HELP anuvaad_uptime_seconds Seconds since process start")
    lines.append("# TYPE anuvaad_uptime_seconds gauge")
    lines.append(f"anuvaad_uptime_seconds {snap['uptime_seconds']}")

    lines.append("# HELP anuvaad_requests_total Total requests per endpoint")
    lines.append("# TYPE anuvaad_requests_total counter")
    for ep, count in snap["total_requests"].items():
        lines.append(f'anuvaad_requests_total{{endpoint="{_safe_label(ep)}"}} {count}')

    lines.append("# HELP anuvaad_errors_total Total errors per endpoint")
    lines.append("# TYPE anuvaad_errors_total counter")
    for ep, count in snap["total_errors"].items():
        lines.append(f'anuvaad_errors_total{{endpoint="{_safe_label(ep)}"}} {count}')

    lines.append("# HELP anuvaad_model_calls_total Total calls per model")
    lines.append("# TYPE anuvaad_model_calls_total counter")
    for model, count in snap["model_calls"].items():
        lines.append(f'anuvaad_model_calls_total{{model="{_safe_label(model)}"}} {count}')

    lines.append("# HELP anuvaad_model_errors_total Total errors per model")
    lines.append("# TYPE anuvaad_model_errors_total counter")
    for model, count in snap["model_errors"].items():
        lines.append(f'anuvaad_model_errors_total{{model="{_safe_label(model)}"}} {count}')

    lines.append("# HELP anuvaad_cache_hits_total Total cache hits")
    lines.append("# TYPE anuvaad_cache_hits_total counter")
    lines.append(f"anuvaad_cache_hits_total {snap['cache_hits']}")
    lines.append("# HELP anuvaad_cache_misses_total Total cache misses")
    lines.append("# TYPE anuvaad_cache_misses_total counter")
    lines.append(f"anuvaad_cache_misses_total {snap['cache_misses']}")

    lines.append("# HELP anuvaad_avg_latency_ms Rolling average latency per endpoint")
    lines.append("# TYPE anuvaad_avg_latency_ms gauge")
    for ep, lat in snap["average_latency_ms"].items():
        lines.append(f'anuvaad_avg_latency_ms{{endpoint="{_safe_label(ep)}"}} {lat}')

    lines.append(
        "# HELP anuvaad_p95_latency_ms_per_process_last_100 Nearest-rank p95 from the process's latest 100 requests"
    )
    lines.append("# TYPE anuvaad_p95_latency_ms_per_process_last_100 gauge")
    for ep, lat in snap["p95_latency_ms_per_process_last_100"].items():
        lines.append(f'anuvaad_p95_latency_ms_per_process_last_100{{endpoint="{_safe_label(ep)}"}} {lat}')

    if "memory_watermark_mb" in snap:
        lines.append("# HELP anuvaad_memory_watermark_mb Process memory high water mark in MB")
        lines.append("# TYPE anuvaad_memory_watermark_mb gauge")
        lines.append(f"anuvaad_memory_watermark_mb {snap['memory_watermark_mb']}")

    if "cache_hit_ratio" in snap:
        lines.append("# HELP anuvaad_cache_hit_ratio Cache hit ratio")
        lines.append("# TYPE anuvaad_cache_hit_ratio gauge")
        lines.append(f"anuvaad_cache_hit_ratio {snap['cache_hit_ratio']}")

    if "historical_peak_memory_watermark_mb" in snap:
        lines.append("# HELP anuvaad_historical_peak_memory_watermark_mb All-time peak process memory watermark in MB")
        lines.append("# TYPE anuvaad_historical_peak_memory_watermark_mb gauge")
        lines.append(f"anuvaad_historical_peak_memory_watermark_mb {snap['historical_peak_memory_watermark_mb']}")

    lines.append("")
    return PlainTextResponse("\n".join(lines), media_type="text/plain; version=0.0.4; charset=utf-8")


@router.get("/metrics/history", dependencies=[Depends(rate_limiter(20, 60))])
async def get_metrics_history(request: Request, limit: int = 20):
    """Return historical telemetry checkpoints. Protected by HTTP Basic Auth.

    SEC-MET-01: Rate-limited to 20 req/min per IP.
    """
    if not _check_metrics_auth(request):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized"},
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )
    clamped_limit = max(1, min(limit, 50))
    history = await metrics.get_telemetry_history(limit=clamped_limit)
    return {"checkpoints": history, "count": len(history)}


@router.get("/cache-stats", dependencies=[Depends(rate_limiter(20, 60))])
async def get_cache_stats(request: Request):
    """Return stats for the cache.

    FIX-07 (P1-05): Now protected by the same HTTP Basic Auth as /metrics.
    Previously this endpoint was unauthenticated and exposed internal cache
    information to any caller.
    SEC-MET-01: Rate-limited to 20 req/min per IP.
    """
    if not _check_metrics_auth(request):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized"},
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )
    stats = cache.fallback.stats()
    stats["cache_type"] = "redis" if cache.client else "lru"
    stats["redis_connected"] = bool(cache.client)
    return stats


@router.get("/usage")
async def get_usage(email: str | None = Depends(get_optional_user_email_from_request)):
    """Return today's translation count and limit for the authenticated user."""
    if not email:
        raise HTTPException(status_code=401, detail="Unauthorized")
    count = await get_today_usage_count(email)
    is_pro = await get_user_pro_status(email)
    mode = await get_active_protection_mode()
    is_admin = email.lower() in ADMIN_EMAILS
    policy = compute_quota_policy(is_pro=is_pro, is_admin=is_admin, mode=mode)
    return {
        "translations_today": count,
        "daily_limit": None if is_pro or is_admin or policy.daily_limit == -1 else policy.daily_limit,
        "is_pro": is_pro,
    }


@router.get("/sentry-test")
async def sentry_test():
    """Test endpoint to trigger a deliberate error for Sentry verification"""
    if IS_PRODUCTION:
        raise HTTPException(status_code=404, detail="Not found")
    raise ZeroDivisionError("Deliberate error for Sentry verification")


@router.get("/system/telemetry")
async def get_system_telemetry(request: Request):
    """Return real-time telemetry metrics for platform monitoring.

    SEC-TEL-01: Protected by HTTP Basic Auth (same credentials as /metrics).
    Previously this endpoint was unauthenticated and exposed operational
    intelligence (AI provider config, Redis state, per-endpoint error rates)
    to any anonymous caller.
    """
    if not _check_metrics_auth(request):
        return JSONResponse(
            status_code=401,
            content={"detail": "Unauthorized"},
            headers={"WWW-Authenticate": 'Basic realm="metrics"'},
        )
    from datetime import datetime

    snap = await metrics.snapshot()
    history = await metrics.get_telemetry_history(limit=5)
    return {
        "status": "healthy",
        "timestamp": datetime.now(UTC).isoformat(),
        "ai_providers": {
            "groq_configured": bool(GROQ_API_KEY),
            "deepseek_configured": bool(DEEPSEEK_API_KEY),
        },
        "cache": {
            "type": "redis" if cache.client else "lru",
            "redis_connected": bool(cache.client),
        },
        "telemetry": snap,
        "history": history,
    }


@router.post("/cron/prune", dependencies=[Depends(rate_limiter(5, 60))])
async def cron_prune_database(request: Request):
    """Scheduled database footprint cleanup endpoint.

    Invoked by Render Cron, GitHub Actions, or Vercel Cron.
    Secured by CRON_SECRET header, bearer token, or query param.
    """
    from app.core.config import CRON_SECRET
    from app.queue.tasks import prune_database_footprint_async

    auth_header = request.headers.get("Authorization", "")
    cron_header = request.headers.get("X-Cron-Secret", "")

    token = ""
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
    elif cron_header:
        token = cron_header

    if not CRON_SECRET:
        raise HTTPException(
            status_code=503,
            detail="Cron endpoint not configured — CRON_SECRET is empty.",
        )

    if not token or not secrets.compare_digest(token, CRON_SECRET):
        raise HTTPException(status_code=401, detail="Invalid or missing cron secret")

    result = await prune_database_footprint_async()
    return JSONResponse(content={"success": True, "details": result})


def _require_enterprise_routers_enabled() -> None:
    if os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() not in ("true", "1", "yes"):
        raise HTTPException(status_code=404, detail="Not Found")


@router.post("/audit/verify", dependencies=[Depends(rate_limiter(30, 60))])
async def verify_audit_receipt_endpoint(payload: dict):
    """Verify cryptographic Zero Code Retention (ZDR) receipt."""
    _require_enterprise_routers_enabled()
    from app.core.audit import verify_audit_receipt

    user_id = str(payload.get("user_id", ""))
    timestamp_utc = str(payload.get("timestamp_utc", ""))
    code_hash = str(payload.get("code_hash", "") or payload.get("sha256_input_hash", ""))
    audit_digest = str(payload.get("audit_digest", ""))

    if not (user_id and timestamp_utc and code_hash and audit_digest):
        raise HTTPException(
            status_code=400,
            detail="Missing required fields: user_id, timestamp_utc, code_hash, audit_digest",
        )

    is_valid = verify_audit_receipt(
        user_id=user_id,
        timestamp_utc=timestamp_utc,
        code_hash=code_hash,
        audit_digest=audit_digest,
    )

    return {
        "valid": is_valid,
        "user_id": user_id,
        "timestamp_utc": timestamp_utc,
        "code_hash": code_hash,
        "retention_policy": "RAM_ONLY_EPHEMERAL",
    }


@router.post("/equivalence/evaluate", dependencies=[Depends(rate_limiter(15, 60))])
async def evaluate_code_equivalence_endpoint(payload: dict):
    _require_enterprise_routers_enabled()
    from app.services.verification.equivalence_harness import EquivalenceHarness

    source_code = str(payload.get("source_code", ""))
    target_code = str(payload.get("target_code", ""))
    source_language = str(payload.get("source_language", "python"))
    target_language = str(payload.get("target_language", "go"))
    user_id = str(payload.get("user_id", "anonymous"))

    if not source_code or not target_code:
        raise HTTPException(status_code=400, detail="source_code and target_code are required")

    report = await asyncio.to_thread(
        EquivalenceHarness.evaluate,
        source_language=source_language,
        target_language=target_language,
        source_code=source_code,
        target_code=target_code,
        user_id=user_id,
    )
    return report.to_dict()
