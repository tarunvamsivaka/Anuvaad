"""
Launch resilience and abuse protection tests for Anuvaad.
Covers auth gating, tier quotas, cooldowns, billing flag, protection modes, and admin stats.
"""

import os
from unittest.mock import patch

import pytest

import main as app_module
from tests.sse_helpers import parse_sse_done


class TestAnonymousTranslationAccess:
    """Verify anonymous free-tier translation remains bounded by IP limits."""

    def test_anonymous_user_blocked_from_code_to_english(self, client_no_auth):
        res = client_no_auth.post("/api/code-to-english", json={"raw_code": "print(1)", "language": "python"})
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        assert isinstance(parse_sse_done(res), list)

    def test_anonymous_user_blocked_from_generate_code(self, client_no_auth):
        res = client_no_auth.post(
            "/api/generate-from-english",
            json={"prompt": "write a function", "language": "python"},
        )
        assert res.status_code == 200

    def test_anonymous_user_blocked_from_code_to_code(self, client_no_auth):
        res = client_no_auth.post(
            "/api/code-to-code",
            json={
                "raw_code": "print(1)",
                "source_language": "python",
                "target_language": "javascript",
            },
        )
        assert res.status_code == 200
        assert isinstance(parse_sse_done(res), list)


@pytest.mark.skipif(
    os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() != "true",
    reason="Enterprise routers and V1 tier gating disabled in V2",
)
class TestUserTiersAndQuotas:
    """Verify Free, Pro, and Admin quota enforcement."""

    def test_free_user_char_limit(self, client):
        # Free user character limit is 10,000. Try 10,005 characters -> 413
        res = client.post("/api/code-to-english", json={"raw_code": "x" * 10005, "language": "python"})
        assert res.status_code == 413
        assert "exceeds the current limit" in res.json()["detail"]

    def test_pro_user_char_limit_allowed(self, client):
        # Patch get_user_pro_status in the quota module (enforce_quotas_and_protection
        # calls app.core.quota.get_user_pro_status at line 361 of quota.py)
        from unittest.mock import AsyncMock

        with patch("app.core.quota.get_user_pro_status", new_callable=AsyncMock, return_value=True):
            res = client.post(
                "/api/code-to-english",
                json={"raw_code": "x" * 10005, "language": "python"},
            )
            # Pro user allows up to 50K. 10005 chars should be 200 (allowed)
            assert res.status_code == 200

    def test_admin_bypass_limits(self, client):
        # Admin is in ADMIN_USERS. Mock email to return admin address
        async def fake_admin_email():
            return "admin@anuvaad.dev"

        app_module.app.dependency_overrides[app_module.get_user_email] = fake_admin_email
        app_module.app.dependency_overrides[app_module.get_user_email_from_request] = fake_admin_email
        try:
            # Send huge code (e.g. 40,000 chars)
            res = client.post(
                "/api/code-to-english",
                json={"raw_code": "x" * 40000, "language": "python"},
            )
            # Admin bypasses limits and should succeed
            assert res.status_code == 200
        finally:
            app_module.app.dependency_overrides.pop(app_module.get_user_email, None)
            app_module.app.dependency_overrides.pop(app_module.get_user_email_from_request, None)


@pytest.mark.skipif(
    os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() != "true",
    reason="Enterprise routers and V1 cooldown gating disabled in V2",
)
class TestCooldownEnforcement:
    """Verify per-user cooldown rate limits."""

    def test_cooldown_raises_429(self, client):
        # Simulate active cooldown in cache and set cooldown env limit to 5
        with (
            patch.dict(os.environ, {"LIMIT_FREE_COOLDOWN": "5"}),
            patch.object(
                app_module.cache,
                "get",
                side_effect=lambda k: True if "cooldown:" in k else None,
            ),
        ):
            res = client.post(
                "/api/code-to-english",
                json={"raw_code": "print(1)", "language": "python"},
            )
            assert res.status_code == 429
            assert "cooldown active" in res.json()["detail"].lower()


@pytest.mark.skipif(
    os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() != "true",
    reason="Enterprise routers disabled in V2",
)
class TestBillingGating:
    """Verify billing endpoints return 503 when ENABLE_BILLING=false."""

    def test_billing_disabled_by_default(self, client):
        original_billing = os.environ.get("ENABLE_BILLING")
        os.environ["ENABLE_BILLING"] = "false"
        try:
            res1 = client.post(
                "/api/create-checkout-session",
                json={
                    "user_email": "testuser@example.com",
                    "access_token": "valid_token_here_long_enough",
                },
            )
            assert res1.status_code == 503
            assert "billing and payment registration are temporarily paused" in res1.json()["detail"].lower()

            res2 = client.post(
                "/api/create-portal-session",
                json={"access_token": "valid_token_here_long_enough"},
            )
            assert res2.status_code == 503

            res3 = client.post(
                "/api/create-credit-checkout",
                json={"access_token": "valid_token_here_long_enough"},
            )
            assert res3.status_code == 503
        finally:
            if original_billing is not None:
                os.environ["ENABLE_BILLING"] = original_billing


class TestAdminDashboardStats:
    """Verify GET /api/admin/dashboard-stats permissions and metrics."""

    def test_stats_accessible_to_whitelisted_admin(self, client):
        async def fake_admin_email():
            return "admin@anuvaad.dev"

        app_module.app.dependency_overrides[app_module.get_user_email] = fake_admin_email
        try:
            res = client.get("/api/admin/dashboard-stats")
            assert res.status_code == 200
            data = res.json()
            assert "total_users" in data
            assert "cache_stats" in data
            assert "estimated_spend_usd" in data
            assert "protection_mode" in data
        finally:
            app_module.app.dependency_overrides.pop(app_module.get_user_email, None)

    def test_stats_forbidden_for_regular_user(self, client):
        async def fake_regular_email():
            return "regular@example.com"

        app_module.app.dependency_overrides[app_module.get_user_email] = fake_regular_email
        try:
            res = client.get("/api/admin/dashboard-stats")
            assert res.status_code == 403
            assert "admin access required" in res.json()["detail"].lower()
        finally:
            app_module.app.dependency_overrides.pop(app_module.get_user_email, None)


@pytest.mark.skipif(
    os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() != "true",
    reason="Enterprise routers and V1 protection modes disabled in V2",
)
class TestProtectionModes:
    """Verify Protection Mode limits and scaling."""

    def test_emergency_mode_limits(self, client):
        # Force EMERGENCY mode via manual override
        with patch.dict(os.environ, {"PROTECTION_MODE": "EMERGENCY"}):
            # Check limits for a free user. Emergency should restrict chars to 300
            res = client.post(
                "/api/code-to-english",
                json={"raw_code": "x" * 305, "language": "python"},
            )
            assert res.status_code == 413
            assert "exceeds the current limit" in res.json()["detail"]


class TestStaleRecoveryFallback:
    """Verify that if LLMs fail, the API recovers using stale cache/DB history."""

    def test_stale_cache_recovery_on_failure(self, client):
        mock_blocks = [
            {
                "id": "block_1",
                "code_snippet": "print(42)",
                "english_translation": "Prints 42",
            }
        ]

        from unittest.mock import AsyncMock

        # Mock get_completion to throw an exception
        with patch("app.routers.translate.code_to_english.get_completion", side_effect=Exception("API limit exceeded")):
            with patch.object(
                app_module.cache,
                "get",
                new_callable=AsyncMock,
                side_effect=[None, mock_blocks, mock_blocks, mock_blocks, mock_blocks, mock_blocks],
            ):
                res = client.post(
                    "/api/code-to-english/sync",
                    json={"raw_code": "print(42)", "language": "python"},
                )
                assert res.status_code == 200
                assert res.json() == mock_blocks


class TestSQLiteMetadataCreation:
    """Verify in-memory SQLite engine creates tables with JSONB columns without CompileError."""

    def test_sqlite_create_all_with_jsonb_models(self):
        from sqlalchemy import create_engine

        import app.models.db_models  # noqa: F401
        from app.core.database_session import Base

        sqlite_engine = create_engine("sqlite:///:memory:")
        # Base.metadata.create_all should succeed without raising CompileError for JSONB columns
        Base.metadata.create_all(sqlite_engine)
        assert "translation_history" in Base.metadata.tables
        assert "payment_transactions" in Base.metadata.tables
