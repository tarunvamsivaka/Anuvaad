"""Focused V2 pre-launch regression tests (P0/P1 audit remediations)."""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from main import app


@pytest.fixture
def client():
    with TestClient(app) as tc:
        yield tc


def test_share_endpoint_returns_both_result_blocks_and_blocks(client):
    sample_blocks = [{"id": "b1", "code_snippet": "print('hi')", "english_translation": "Shows hi on screen."}]
    fake_item = {
        "id": "abc-123",
        "mode": "Code → English",
        "source_language": "python",
        "target_language": "english",
        "input_preview": "[ZDR-PROTECTED: 11 chars | python]",
        "blocks": sample_blocks,
        "is_public": True,
        "share_expires_at": None,
        "model_used": "Groq GPT-OSS 20B",
        "created_at": "2026-12-03T10:00:00Z",
    }

    with patch(
        "app.routers.history.translation_repo.get_by_id",
        new_callable=AsyncMock,
        return_value=fake_item,
    ):
        res = client.get("/api/v1/share/abc-123")

    assert res.status_code == 200
    data = res.json()
    assert data["result_blocks"] == sample_blocks
    assert data["blocks"] == sample_blocks


def test_history_encryption_falls_back_to_config_keys(monkeypatch):
    from app.core import config as app_config
    from app.core import history_encryption

    key = Fernet.generate_key().decode()
    monkeypatch.delenv("HISTORY_ENCRYPTION_KEYS", raising=False)
    monkeypatch.setattr(app_config, "HISTORY_ENCRYPTION_KEYS", key)
    history_encryption._fernet_from_key_string.cache_clear()

    payload = [{"id": "b1", "code_snippet": "x = 1", "english_translation": "Sets x to 1."}]
    ciphertext = history_encryption.encrypt_blocks(payload)
    assert history_encryption.decrypt_blocks(ciphertext) == payload


def test_privacy_may_store_code_history_fails_closed_on_db_error(monkeypatch):
    from app.repositories import privacy

    monkeypatch.setenv("TESTING", "false")
    with patch.object(privacy, "get_preferences", new_callable=AsyncMock, side_effect=RuntimeError("db down")):
        allowed = asyncio.run(privacy.may_store_code_history("user@example.com"))
    assert allowed is False


def test_audit_and_equivalence_return_404_when_enterprise_routers_disabled(client, monkeypatch):
    monkeypatch.setenv("ENABLE_ENTERPRISE_ROUTERS", "false")

    res_audit = client.post(
        "/api/v1/audit/verify",
        json={"user_id": "u", "timestamp_utc": "t", "code_hash": "h", "audit_digest": "d"},
    )
    assert res_audit.status_code == 404

    res_equiv = client.post(
        "/api/v1/equivalence/evaluate",
        json={"source_code": "x=1", "target_code": "x=1"},
    )
    assert res_equiv.status_code == 404


def test_cron_prune_rejects_query_secret_and_accepts_header(client, monkeypatch):
    import app.core.config as app_config

    monkeypatch.setattr(app_config, "CRON_SECRET", "top-secret-cron")

    with patch("app.core.rate_limit.cache.incr_rate_limit", new_callable=AsyncMock, return_value=1):
        res_query = client.post("/api/v1/cron/prune?secret=top-secret-cron")
        assert res_query.status_code == 401

        with patch(
            "app.queue.tasks.prune_database_footprint_async",
            new_callable=AsyncMock,
            return_value={"pruned": 0},
        ):
            res_header = client.post(
                "/api/v1/cron/prune",
                headers={"X-Cron-Secret": "top-secret-cron"},
            )
        assert res_header.status_code == 200
        assert res_header.json()["success"] is True


def test_translate_sync_parses_fenced_and_prose_wrapped_json(client):
    fenced = 'Sure! Here is your update:\n```json\n{"updated_code": "x = 2\\nprint(x)", "blocks": [{"id": "b1", "code_snippet": "x = 2\\nprint(x)", "english_translation": "Sets x to 2 and prints it."}]}\n```'

    with (
        patch(
            "app.routers.translate.english_to_code.get_completion",
            new_callable=AsyncMock,
            return_value=(fenced, "NVIDIA NIM"),
        ),
        patch(
            "app.routers.translate.english_to_code._require_valid_generated_code",
            new_callable=AsyncMock,
            return_value=SimpleNamespace(structural_similarity=1.0, has_parse_errors_in_target=False, warnings=[]),
        ),
    ):
        res = client.post(
            "/api/v1/translate/sync",
            json={
                "original_code": "x = 1\nprint(x)",
                "updated_english": "Set x to 2 and print it",
                "language": "python",
            },
        )

    assert res.status_code == 200
    assert res.json()["updated_code"] == "x = 2\nprint(x)"


def test_auth_jwks_unknown_kid_cooldown_and_empty_keys_preservation(monkeypatch):
    from cryptography.hazmat.primitives.asymmetric import ec

    from app.core import auth

    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_key = private_key.public_key()

    auth._jwks_cache.clear()
    auth._jwks_cache["known-kid"] = pub_key
    auth._jwks_fetched_at = 10**12  # fresh TTL
    auth._jwks_last_unknown_kid_fetch = 0.0

    fetch_count = 0

    class FakeResp:
        def __init__(self, payload):
            self._payload = payload

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

    class FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url):
            nonlocal fetch_count
            fetch_count += 1
            return FakeResp({"keys": []})

    monkeypatch.setattr(auth, "SUPABASE_URL", "https://example.supabase.co")
    with patch("app.core.auth.httpx.AsyncClient", return_value=FakeClient()):
        first = asyncio.run(auth._get_jwks_public_key("attacker-kid-1"))
        second = asyncio.run(auth._get_jwks_public_key("attacker-kid-2"))

    assert first is None
    assert second is None
    assert fetch_count == 1  # Cooldown blocked second unauthenticated unknown-kid fetch
    assert "known-kid" in auth._jwks_cache  # Empty JWKS response preserved existing keys


def test_cache_expire_only_on_first_hit_and_user_stats_prefix_invalidation():
    from app.core.cache import RedisCache

    rc = RedisCache()
    calls = []

    class FakeClient:
        async def incr(self, key):
            calls.append(("incr", key))
            return 1 if len([c for c in calls if c[0] == "incr"]) == 1 else 2

        async def expire(self, key, window):
            calls.append(("expire", key, window))

        async def scan(self, cursor, match=None, count=100):
            calls.append(("scan", cursor, match))
            return "0", ["user_stats:u@example.com:None"]

        async def delete(self, *keys):
            calls.append(("delete", keys))

    rc.client = FakeClient()
    rc._backend = "upstash"

    c1 = asyncio.run(rc.incr_rate_limit("rl:k1", 60))
    c2 = asyncio.run(rc.incr_rate_limit("rl:k1", 60))
    assert (c1, c2) == (1, 2)
    assert [c for c in calls if c[0] == "expire"] == [("expire", "rl:k1", 60)]

    asyncio.run(rc.delete_prefix("user_stats:u@example.com"))
    assert ("delete", ("user_stats:u@example.com:None",)) in calls


def test_user_subscription_code_history_opt_in_defaults_true_and_respects_false(monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    from app.models.db_models import UserSubscription
    from app.repositories import privacy

    engine = create_engine("sqlite:///:memory:")
    UserSubscription.__table__.create(engine)
    with Session(engine) as session:
        sub = UserSubscription(user_email="test@example.com")
        session.add(sub)
        session.flush()
        assert sub.code_history_opt_in is True

    monkeypatch.setattr(
        privacy,
        "_get_subscription_row",
        AsyncMock(return_value=SimpleNamespace(cloud_processing_consent_at=None, code_history_opt_in=False)),
    ) if hasattr(privacy, "_get_subscription_row") else None

    class FakeResult:
        def scalar_one_or_none(self):
            return SimpleNamespace(cloud_processing_consent_at=None, code_history_opt_in=False)

    class FakeSession:
        async def execute(self, *args, **kwargs):
            return FakeResult()

    class FakeSessionCtx:
        async def __aenter__(self):
            return FakeSession()

        async def __aexit__(self, *args):
            return False

    monkeypatch.setattr(privacy, "AsyncSessionLocal", lambda: FakeSessionCtx())
    prefs = asyncio.run(privacy.get_preferences("optout@example.com"))
    assert prefs["code_history"] is False


def test_completion_excludes_cerebras_and_deepseek_by_default(monkeypatch):
    from unittest.mock import MagicMock

    from app.services.ai import completion

    monkeypatch.delenv("ENABLE_EXTENDED_PROVIDERS", raising=False)

    fake_resp = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content='{"summary":"ok","blocks":[]}'))]
    )
    groq_client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=AsyncMock(return_value=fake_resp)))
    )
    cerebras_getter = MagicMock(return_value=object())
    deepseek_getter = MagicMock(return_value=object())

    monkeypatch.setattr(completion, "_gw", lambda name, default: getattr(completion, name, default))
    monkeypatch.setattr(completion, "_get_groq_client", lambda: groq_client)
    monkeypatch.setattr(completion, "_get_gemini_client", lambda: None)
    monkeypatch.setattr(completion, "_get_nvidia_client", lambda: None)
    monkeypatch.setattr(completion, "_get_openrouter_client", lambda: None)
    monkeypatch.setattr(completion, "_get_cerebras_client", cerebras_getter)
    monkeypatch.setattr(completion, "_get_deepseek_client", deepseek_getter)
    monkeypatch.setattr(completion, "check_and_track_groq_limits", AsyncMock(return_value=True))
    monkeypatch.setattr(completion, "_inject_symbol_contract", AsyncMock(return_value="sys"))

    text, model = asyncio.run(completion.get_completion(prompt="x = 1", system_instruction="sys", mode="explanation"))
    assert "ok" in text
    assert model == "Groq GPT-OSS 120B"
    cerebras_getter.assert_not_called()
    deepseek_getter.assert_not_called()


def test_v2_zero_billing_routes_not_mounted(monkeypatch):
    monkeypatch.setenv("ENABLE_ENTERPRISE_ROUTERS", "false")
    monkeypatch.setenv("ENABLE_BILLING", "false")
    paths = [getattr(route, "path", "") for route in app.routes]
    forbidden = [p for p in paths if any(tok in p.lower() for tok in ("/billing", "/stripe", "/razorpay"))]
    assert forbidden == []


def test_get_preferences_fails_closed_on_db_error_and_quota_blocks_without_consent(monkeypatch):
    from fastapi import HTTPException
    from starlette.requests import Request

    from app.core.quota import enforce_quotas_and_protection
    from app.repositories import privacy

    class BrokenSessionCtx:
        async def __aenter__(self):
            raise RuntimeError("db unavailable")

        async def __aexit__(self, *args):
            return False

    monkeypatch.setattr(privacy, "AsyncSessionLocal", lambda: BrokenSessionCtx())
    prefs = asyncio.run(privacy.get_preferences("student@example.com"))
    assert prefs == {"cloud_processing": False, "code_history": False}

    monkeypatch.setenv("TESTING", "false")
    monkeypatch.setattr(
        privacy, "get_preferences", AsyncMock(return_value={"cloud_processing": False, "code_history": True})
    )
    req = Request({"type": "http", "headers": []})
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(enforce_quotas_and_protection(req, "student@example.com", 20))
    assert exc_info.value.status_code == 403


def test_completion_fails_over_on_truncated_json(monkeypatch):
    from app.services.ai import completion

    monkeypatch.delenv("ENABLE_EXTENDED_PROVIDERS", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "test-groq")

    truncated_resp = SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(content='{"summary": "Java cashier", "blocks": [{"id": "b1"'),
                finish_reason="length",
            )
        ]
    )
    valid_json = '{"summary": "Adds two numbers.", "blocks": [{"id": "b1", "code_snippet": "x=1", "english_translation": "Sets x to 1."}]}'
    valid_resp = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content=valid_json), finish_reason="stop")]
    )

    groq_client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=AsyncMock(return_value=truncated_resp)))
    )
    gemini_client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=AsyncMock(return_value=valid_resp)))
    )

    monkeypatch.setattr(completion, "_gw", lambda name, default: getattr(completion, name, default))
    monkeypatch.setattr(completion, "_get_groq_client", lambda: groq_client)
    monkeypatch.setattr(completion, "_get_gemini_client", lambda: gemini_client)
    monkeypatch.setattr(completion, "_get_nvidia_client", lambda: None)
    monkeypatch.setattr(completion, "_get_openrouter_client", lambda: None)
    monkeypatch.setattr(completion, "check_and_track_groq_limits", AsyncMock(return_value=True))
    monkeypatch.setattr(completion, "_inject_symbol_contract", AsyncMock(return_value="sys"))

    text, model = asyncio.run(
        completion.get_completion(
            prompt="int x = 1;",
            system_instruction="sys",
            mode="explanation",
            response_format="json_object",
        )
    )
    assert model == "Google Gemini 3.5 Flash-Lite"
    assert "Sets x to 1." in text


def test_heavy_code_prefers_gemini_first(monkeypatch):
    from app.services.ai import completion

    monkeypatch.delenv("ENABLE_EXTENDED_PROVIDERS", raising=False)
    monkeypatch.setenv("GROQ_API_KEY", "test-groq")

    call_order: list[str] = []

    async def gemini_create(**kwargs):
        call_order.append("gemini")
        return SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(
                        content='{"summary": "Ok", "blocks": [{"id": "b1", "code_snippet": "a", "english_translation": "Does a."}]}'
                    ),
                    finish_reason="stop",
                )
            ]
        )

    async def groq_create(**kwargs):
        call_order.append("groq")
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content="{}"), finish_reason="stop")])

    gemini_client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=gemini_create)))
    groq_client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=groq_create)))

    monkeypatch.setattr(completion, "_gw", lambda name, default: getattr(completion, name, default))
    monkeypatch.setattr(completion, "_get_groq_client", lambda: groq_client)
    monkeypatch.setattr(completion, "_get_gemini_client", lambda: gemini_client)
    monkeypatch.setattr(completion, "_get_nvidia_client", lambda: None)
    monkeypatch.setattr(completion, "_get_openrouter_client", lambda: None)
    monkeypatch.setattr(completion, "check_and_track_groq_limits", AsyncMock(return_value=True))
    monkeypatch.setattr(completion, "_inject_symbol_contract", AsyncMock(return_value="sys"))

    _, model = asyncio.run(
        completion.get_completion(
            prompt="class Big {}",
            system_instruction="sys",
            mode="explanation",
            response_format="json_object",
            prefer_long_context=True,
        )
    )
    assert model == "Google Gemini 3.5 Flash-Lite"
    assert call_order == ["gemini"]


def test_parse_explanation_salvages_truncated_json():
    from app.routers.translate.code_to_english import (
        _parse_explanation_response,
        format_plain_english_response,
        normalize_blocks,
    )

    truncated = (
        '{\n  "summary": "This Java program counts change.",\n'
        '  "blocks": [\n'
        '    {"id": "block_1", "code_snippet": "int n;", "english_translation": "Creates a variable called n."},\n'
        '    {"id": "block_2", "code_snippet": "n = 5;", "english_translation": "Sets n to 5."},\n'
        '    {"id": "block_3", "code_snippet": "System.out.println(n);", "english_translation": "Prints'
    )
    parsed = _parse_explanation_response(truncated, "int n;\nn = 5;")
    assert parsed.get("_recovered") is True
    assert parsed["summary"] == "This Java program counts change."
    assert len(parsed["blocks"]) == 2

    blocks = normalize_blocks(parsed, model_used="Google Gemini 3.5 Flash-Lite", tier="free")
    plain = format_plain_english_response(blocks, summary=parsed["summary"], tone="simple")
    assert "Creates a variable called n." in plain
    assert "Sets n to 5." in plain
    assert "{" not in plain
    assert '"block_1"' not in plain


def test_parse_explanation_rejects_unrecoverable_json():
    from app.routers.translate.code_to_english import _parse_explanation_response

    broken = '{\n  "summary": "Broken",\n  "blocks": [\n    {"id": "block_1", "code_snippet": "x=1"'
    with pytest.raises(ValueError, match="Malformed JSON explanation"):
        _parse_explanation_response(broken, "x=1")


def test_recovered_explanation_skips_redis_cache(client):
    truncated = (
        '{"summary": "Adds numbers.", "blocks": ['
        '{"id": "b1", "code_snippet": "def add(a, b):", "english_translation": "Defines add."},'
        '{"id": "b2", "code_snippet": "return a + b", "english_translation": "Returns'
    )
    put_mock = AsyncMock()
    with (
        patch("app.routers.translate.code_to_english.cache.get", new_callable=AsyncMock, return_value=None),
        patch("app.routers.translate.code_to_english.cache.put", put_mock),
        patch(
            "app.routers.translate.code_to_english.get_completion",
            new_callable=AsyncMock,
            return_value=(truncated, "OpenRouter Free"),
        ),
    ):
        res = client.post(
            "/api/v1/translate/code-to-english",
            json={"raw_code": "def add(a, b):\n    return a + b", "language": "python", "tone": "simple"},
        )

    assert res.status_code == 200
    body = res.json()
    assert "_recovered" not in body
    assert "Defines add." in body["plain_english"]
    put_mock.assert_not_awaited()


def test_health_includes_coop_and_hardened_csp(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.headers.get("Cross-Origin-Opener-Policy") == "same-origin"
    csp = res.headers.get("Content-Security-Policy", "")
    assert "object-src 'none'" in csp


def test_root_health_endpoints_never_rate_limited(client, monkeypatch):
    import app.api.middleware.rate_limit as rl

    monkeypatch.setattr(rl, "RATE_LIMIT_IP_MAX", 2)
    with patch.object(rl.cache, "incr_rate_limit", new_callable=AsyncMock, return_value=999):
        for _ in range(5):
            res = client.get("/health", headers={"X-Forwarded-For": "203.0.113.10"})
            assert res.status_code == 200
        for endpoint in ("/health/live", "/health/ready"):
            res = client.get(endpoint, headers={"X-Forwarded-For": "203.0.113.10"})
            assert res.status_code != 429
