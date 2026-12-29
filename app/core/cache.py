import collections
import hashlib
import json
import os
import sys
import time
import types
from urllib.parse import urlparse

from app.core.config import logger


def _extract_redis_password(url: str) -> str | None:
    """Extract Redis password using proper URL parsing (SEC-07)."""
    try:
        parsed = urlparse(url)
        return parsed.password or None
    except Exception:
        return None


class LRUCache:
    """In-memory LRU cache for development fallback.
    No threading.Lock needed — asyncio is single-threaded cooperative;
    there is no true concurrency within a single coroutine chain.
    """

    def __init__(self, max_size: int = None):
        self.cache = collections.OrderedDict()
        self.max_size = max_size if max_size is not None else int(os.getenv("CACHE_LRU_MAX_SIZE", "100"))
        self.hits = 0
        self.misses = 0

    def get(self, key: str):
        if key in self.cache:
            val, expires_at = self.cache[key]
            # Use time.monotonic() — faster, immune to system clock adjustments
            if expires_at is not None and time.monotonic() > expires_at:
                del self.cache[key]
                self.misses += 1
                return None
            self.cache.move_to_end(key)
            self.hits += 1
            return val
        self.misses += 1
        return None

    def set(self, key: str, value: any, ttl: int = None):
        expires_at = time.monotonic() + ttl if ttl is not None else None
        if key in self.cache:
            self.cache.move_to_end(key)
        self.cache[key] = (value, expires_at)
        if len(self.cache) > self.max_size:
            self.cache.popitem(last=False)

    def set_nx(self, key: str, value: any, ttl: int = None) -> bool:
        """Atomically set key to value with optional TTL only if key does not exist or has expired."""
        if key in self.cache:
            _val, expires_at = self.cache[key]
            if expires_at is not None and time.monotonic() > expires_at:
                del self.cache[key]
            else:
                return False
        self.set(key, value, ttl)
        return True

    def stats(self):
        total = self.hits + self.misses
        hit_rate = (self.hits / total) if total > 0 else 0.0
        return {
            "size": len(self.cache),
            "max_size": self.max_size,
            "hit_rate": hit_rate,
            "hits": self.hits,
            "misses": self.misses,
        }

    def delete(self, key: str):
        if key in self.cache:
            del self.cache[key]


class TTLCache:
    """In-memory L1 TTLCache (cachetools-compatible).
    Limits capacity to maxsize and evicts expired keys or oldest entries.
    """

    def __init__(self, maxsize: int = 512, ttl: float = 600.0):
        self.maxsize = maxsize
        self.ttl = ttl
        self._data = collections.OrderedDict()

    def __getitem__(self, key: str):
        val = self.get(key)
        if val is None:
            raise KeyError(key)
        return val

    def __setitem__(self, key: str, value: any):
        self.set(key, value, self.ttl)

    def __contains__(self, key: str) -> bool:
        return self.get(key) is not None

    def __delitem__(self, key: str):
        if key in self._data:
            del self._data[key]

    def get(self, key: str, default: any = None):
        if key in self._data:
            val, expires_at = self._data[key]
            if time.monotonic() > expires_at:
                del self._data[key]
                return default
            self._data.move_to_end(key)
            return val
        return default

    def set(self, key: str, value: any, ttl: float = None):
        t = ttl if ttl is not None else self.ttl
        expires_at = time.monotonic() + t
        if key in self._data:
            self._data.move_to_end(key)
        self._data[key] = (value, expires_at)
        while len(self._data) > self.maxsize:
            self._data.popitem(last=False)

    def set_nx(self, key: str, value: any, ttl: float = None) -> bool:
        """Set key to value with optional TTL only if key does not exist or has expired."""
        if key in self._data:
            _val, expires_at = self._data[key]
            if time.monotonic() > expires_at:
                del self._data[key]
            else:
                return False
        self.set(key, value, ttl)
        return True

    def delete(self, key: str):
        if key in self._data:
            del self._data[key]

    def clear(self):
        self._data.clear()


if "cachetools" not in sys.modules:
    cachetools_mod = types.ModuleType("cachetools")
    cachetools_mod.TTLCache = TTLCache
    sys.modules["cachetools"] = cachetools_mod


class RedisCache:
    """Unified cache and rate-limiter backed by Redis."""

    def __init__(self):
        self.client = None
        self._backend = "memory"

        # Priority 1: Standard Redis via REDIS_URL
        redis_url = os.environ.get("REDIS_URL", "").strip().strip('"').strip("'").strip()
        if redis_url:
            _parsed_initial = urlparse(redis_url)
            if (
                _parsed_initial.hostname
                and (_parsed_initial.hostname == "upstash.io" or _parsed_initial.hostname.endswith(".upstash.io"))
                and _parsed_initial.scheme == "redis"
            ):
                redis_url = "rediss://" + redis_url[len("redis://") :]

            try:
                import redis.asyncio as aioredis

                # SEC-REDIS-01: Warn in production when Redis URL has no password.
                # Redis without AUTH is accessible to all processes on the same network.
                _is_prod = os.getenv("ENV", "development").lower() == "production"
                # SEC-07: Parse Redis URL properly with urlparse to validate actual password
                _parsed_redis = urlparse(redis_url)
                _url_has_auth = bool(_parsed_redis.password)
                if _is_prod and not _url_has_auth:
                    logger.warning(
                        "⚠ SECURITY: REDIS_URL has no password configured. "
                        "In production, Redis must require AUTH to prevent unauthorized access. "
                        "Include the password in the URL: redis://:password@host:port or "
                        "use Upstash (UPSTASH_REDIS_URL/UPSTASH_REDIS_TOKEN) which is TLS-secured."
                    )

                self.client = aioredis.from_url(
                    redis_url,
                    decode_responses=True,
                    socket_timeout=1.0,
                    socket_connect_timeout=1.0,
                    retry_on_timeout=True,
                    health_check_interval=int(os.getenv("REDIS_HEALTH_CHECK_INTERVAL", "0")),
                    socket_keepalive=True,
                )
                self._backend = "redis"
            except Exception as e:
                logger.warning(f"Failed to connect to Redis via REDIS_URL: {e}")

        # Priority 2: Upstash REST (serverless fallback)
        if not self.client:
            url = os.environ.get("UPSTASH_REDIS_URL", "") or os.environ.get("UPSTASH_REDIS_REST_URL", "")
            token = os.environ.get("UPSTASH_REDIS_TOKEN", "") or os.environ.get("UPSTASH_REDIS_REST_TOKEN", "")
            # Validate both are real values, not placeholders or arbitrary URLs
            parsed_url = urlparse(url)
            url_valid = parsed_url.scheme == "https" and bool(
                parsed_url.hostname
                and (parsed_url.hostname == "upstash.io" or parsed_url.hostname.endswith(".upstash.io"))
            )
            token_valid = bool(token and not token.startswith("your_"))
            if url_valid and token_valid:
                try:
                    from upstash_redis.asyncio import Redis

                    self.client = Redis(url=url, token=token)
                    self._backend = "upstash"
                except Exception as e:
                    logger.warning(f"Failed to initialize Upstash Redis: {e}")

        # Two-Tier L1/L2: in-memory L1 TTLCache (maxsize=512, ttl=600)
        self.l1 = TTLCache(maxsize=512, ttl=600.0)
        # Fallback: in-memory LRU for cached values, plus dedicated rate-limit fallback store
        self.fallback = LRUCache()
        self.rate_limit_fallback = LRUCache(max_size=10000)

        if self.client:
            logger.info(f"Redis cache initialized (backend: {self._backend})")
        elif os.getenv("ENV", "development").lower() == "production":
            logger.warning(
                "⚠ PRODUCTION: No Redis configured — using in-memory LRU fallback. "
                "Rate limiting will not persist across restarts or workers. "
                "Set REDIS_URL or UPSTASH_REDIS_URL/UPSTASH_REDIS_TOKEN."
            )
        else:
            logger.info("Redis not configured — using in-memory LRU (development mode)")

    async def get(self, key: str):
        # 1. Check L1 in-memory TTLCache first (0 Upstash Redis calls)
        l1_val = self.l1.get(key)
        if l1_val is not None:
            return l1_val

        # 2. Check L2 Upstash Redis on L1 miss
        if self.client:
            try:
                val = await self.client.get(key)
                if val is not None:
                    parsed = json.loads(val) if isinstance(val, str) else val
                    # Populate L1 on L2 hit
                    self.l1.set(key, parsed)
                    return parsed
            except Exception as e:
                logger.error(f"Redis get error: {e}")
                fb = self.fallback.get(key)
                if fb is not None:
                    self.l1.set(key, fb)
                return fb

        fb = self.fallback.get(key)
        if fb is not None:
            self.l1.set(key, fb)
        return fb

    async def put(self, key: str, value: any, ttl: int = 86400):
        # Populate L1
        self.l1.set(key, value, min(ttl, 600.0))

        if self.client:
            try:
                # Upstash redis client requires setex parameters in correct order or standard set
                if self._backend == "upstash":
                    await self.client.set(key, json.dumps(value), ex=ttl)
                else:
                    await self.client.setex(key, ttl, json.dumps(value))
                return
            except Exception as e:
                logger.error(f"Redis put error: {e}")
        self.fallback.set(key, value, ttl)

    async def set_nx(self, key: str, value: any, ttl: int = 86400) -> bool:
        """Atomically set key to value with TTL only if key does not exist (SET NX EX)."""
        if self.client:
            try:
                val_str = json.dumps(value) if not isinstance(value, str) else value
                res = await self.client.set(key, val_str, ex=ttl, nx=True)
                if res in (True, "OK", 1):
                    self.fallback.set_nx(key, value, ttl)
                    self.l1.set_nx(key, value, min(float(ttl), 600.0))
                    return True
                return False
            except Exception as e:
                logger.error(f"Redis set_nx error: {e}")
        res = self.fallback.set_nx(key, value, ttl)
        if res:
            self.l1.set_nx(key, value, min(float(ttl), 600.0))
        return res

    async def delete(self, key: str):
        self.l1.delete(key)
        if self.client:
            try:
                await self.client.delete(key)
            except Exception as e:
                logger.error(f"Redis delete error: {e}")
        self.fallback.delete(key)

    async def delete_prefix(self, prefix: str) -> None:
        """Delete all keys with the given prefix using SCAN (non-blocking, O(1) per iteration).
        Replaces the previous O(N) blocking KEYS command.
        """
        for key in tuple(self.l1._data):
            if key.startswith(prefix):
                self.l1.delete(key)

        if self.client:
            try:
                cursor = 0
                while True:
                    cursor, keys = await self.client.scan(cursor, match=f"{prefix}*", count=100)
                    if keys:
                        await self.client.delete(*keys)
                    if int(cursor) == 0:
                        break
            except Exception as e:
                logger.error("Redis delete_prefix SCAN error (%s)", type(e).__name__)
        # Always clean the in-memory fallback too
        to_del = [k for k in list(self.fallback.cache.keys()) if k.startswith(prefix)]
        for k in to_del:
            del self.fallback.cache[k]

    def _incr_fallback_counter(self, key: str, amount: int, window: int) -> int:
        existing = self.rate_limit_fallback.cache.get(key)
        now = time.monotonic()
        if existing is not None:
            val, expires_at = existing
            if expires_at is None or now <= expires_at:
                new_val = int(val) + amount
                self.rate_limit_fallback.cache[key] = (new_val, expires_at)
                self.rate_limit_fallback.cache.move_to_end(key)
                return new_val
            del self.rate_limit_fallback.cache[key]
        self.rate_limit_fallback.set(key, amount, window)
        return amount

    async def incr_rate_limit(self, key: str, window: int) -> int:
        """Atomically increment a rate-limit counter and set TTL only on first hit."""
        if self.client:
            try:
                count = int(await self.client.incr(key))
                if count == 1:
                    await self.client.expire(key, window)
                return count
            except Exception as e:
                logger.error("Redis incr error (%s)", type(e).__name__)
        return self._incr_fallback_counter(key, 1, window)

    async def set_int_max(self, key: str, value: int, ttl: int) -> int:
        """Reconcile an integer cache value monotonically to its DB authority."""
        value = int(value)
        if self.client:
            try:
                if self._backend == "upstash":
                    current_raw = await self.client.get(key)
                    current = int(current_raw or 0)
                    if current < value or current_raw is None:
                        await self.client.set(key, value, ex=ttl)
                        current = value
                else:
                    script = (
                        "local current = tonumber(redis.call('GET', KEYS[1]) or '0') "
                        "local incoming = tonumber(ARGV[1]) "
                        "if redis.call('EXISTS', KEYS[1]) == 0 or incoming > current then "
                        "redis.call('SET', KEYS[1], incoming, 'EX', ARGV[2]); current = incoming end "
                        "return current"
                    )
                    current = int(await self.client.eval(script, 1, key, value, ttl))
                self.fallback.set(key, current, ttl)
                self.l1.set(key, current, min(float(ttl), 600.0))
                return current
            except Exception as exc:
                logger.warning("Redis integer reconciliation failed: %s", type(exc).__name__)

        fallback_value = int(self.fallback.get(key) or 0)
        reconciled = max(fallback_value, value)
        self.fallback.set(key, reconciled, ttl)
        self.l1.set(key, reconciled, min(float(ttl), 600.0))
        return reconciled

    async def incr_rate_limit_by(self, key: str, amount: int, window: int) -> int:
        """Atomically increment a rate-limit counter by `amount` and set TTL via pipeline."""
        if self.client:
            try:
                pipe = self.client.pipeline()
                pipe.incrby(key, amount)
                pipe.expire(key, window)
                if hasattr(pipe, "exec"):
                    results = await pipe.exec()
                else:
                    results = await pipe.execute()
                return int(results[0])
            except Exception as e:
                logger.error(f"Redis incr_rate_limit_by error: {e}")
        val = self.fallback.get(key) or 0
        val += amount
        self.fallback.set(key, val, window)
        self.l1.set(key, val, min(float(window), 600.0))
        return val

    # Lua script: atomically INCRBY key1 by 1 and INCRBY key2 by amount2,
    # setting EXPIRE on each only when the key is newly created (TTL == -1).
    # Returns {new_count_key1, new_count_key2}.
    # Using KEYS[] + ARGV[] follows Redis cluster slot safety rules.
    _DUAL_INCR_LUA = """
local c1 = redis.call('INCRBY', KEYS[1], 1)
if redis.call('TTL', KEYS[1]) == -1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
end
local c2 = redis.call('INCRBY', KEYS[2], ARGV[2])
if redis.call('TTL', KEYS[2]) == -1 then
    redis.call('EXPIRE', KEYS[2], ARGV[1])
end
return {c1, c2}
"""

    async def incr_rate_limit_atomic(
        self,
        key1: str,
        key2: str,
        amount2: int,
        window: int,
    ) -> tuple[int, int]:
        """Increment two rate-limit counters atomically in a single Redis round-trip.

        Uses a Lua script executed via EVAL so both INCRBYs and conditional EXPIREs
        are sent in one command, saving one Redis round-trip per translation request.
        This halves Upstash command consumption compared to calling incr_rate_limit()
        + incr_rate_limit_by() sequentially.

        Returns (new_count_key1, new_count_key2).
        On Redis error falls back to sequential in-memory updates.
        """
        if self.client:
            try:
                if self._backend == "upstash":
                    results = await self.client.eval(
                        self._DUAL_INCR_LUA,
                        keys=[key1, key2],
                        args=[window, amount2],
                    )
                else:
                    results = await self.client.eval(
                        self._DUAL_INCR_LUA,
                        2,  # numkeys
                        key1,
                        key2,
                        window,
                        amount2,
                    )
                return int(results[0]), int(results[1])
            except Exception as e:
                logger.error("Redis incr_rate_limit_atomic error (%s)", type(e).__name__)
        # In-memory fallback: replicate the Lua logic without resetting TTL on existing windows
        v1 = self._incr_fallback_counter(key1, 1, window)
        v2 = self._incr_fallback_counter(key2, amount2, window)
        return v1, v2

    async def ping(self):
        if self.client:
            if self._backend == "redis":
                return await self.client.ping()
            await self.client.get("health_ping")
            return True
        return False


# Override hook for unit testing (replaces sys.modules.get("main") hack)
cache_override = None


class CacheProxy:
    def __init__(self, target):
        self._target = target

    def __getattr__(self, name):
        global cache_override
        if cache_override is not None:
            if hasattr(cache_override, name):
                return getattr(cache_override, name)
            if name == "set_nx":
                if hasattr(cache_override, "_store"):

                    async def _override_set_nx(key: str, value: any, ttl: int = 86400) -> bool:
                        if key in cache_override._store:
                            return False
                        await cache_override.put(key, value, ttl)
                        return True

                    return _override_set_nx
                if hasattr(cache_override, "fallback"):

                    async def _override_set_nx(key: str, value: any, ttl: int = 86400) -> bool:
                        return cache_override.fallback.set_nx(key, value, ttl)

                    return _override_set_nx
            return getattr(self._target, name)
        return getattr(self._target, name)


cache = CacheProxy(RedisCache())


def normalize_code_for_cache(code: str) -> str:
    if not code:
        return ""
    code = code.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in code.split("\n")]
    collapsed = []
    prev_blank = False
    for line in lines:
        if not line.strip():
            if not prev_blank:
                collapsed.append("")
                prev_blank = True
        else:
            collapsed.append(line)
            prev_blank = False
    return "\n".join(collapsed).strip()


def cache_key(code: str, language: str, endpoint: str, model: str) -> str:
    normalized = normalize_code_for_cache(code)
    prompt_version = os.getenv("PROMPT_VERSION", "v1")
    return (
        "anuvaad_cache:"
        + hashlib.sha256(f"{endpoint}:{language}:{normalized}:{model}:{prompt_version}".encode()).hexdigest()
    )
