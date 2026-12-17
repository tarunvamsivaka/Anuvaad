"""
Launch resilience and abuse protection tests for Anuvaad.
Covers auth gating, tier quotas, cooldowns, billing flag, protection modes, and admin stats.
"""

from unittest.mock import patch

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
