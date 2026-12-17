"""
API endpoint tests for Anuvaad backend.

Uses the monkey-patched LLM client from conftest.py
so no real API calls are made.
"""

import os
from unittest.mock import patch

from tests.sse_helpers import parse_sse_done


class TestHealthEndpoint:
    """Tests for GET /api/health."""

    def test_health_returns_200(self, client):
        res = client.get("/api/health")
        assert res.status_code == 200

    def test_health_response_shape(self, client):
        data = client.get("/api/health").json()
        assert data["status"] == "healthy"
        assert data["service"] == "anuvaad-api"
        assert "llm_configured" in data
        if os.getenv("ENABLE_ENTERPRISE_ROUTERS", "false").lower() == "true":
            assert "razorpay_configured" in data
        else:
            assert "razorpay_configured" not in data

    def test_system_telemetry_requires_auth(self, client):
        """SEC-TEL-01: /system/telemetry must return 401 without Basic Auth credentials."""
        res = client.get("/api/v1/system/telemetry")
        assert res.status_code == 401
        assert "WWW-Authenticate" in res.headers

    def test_system_telemetry_with_valid_auth(self, client):
        """SEC-TEL-01: /system/telemetry returns 200 with valid Basic Auth credentials."""
        import base64

        test_user = "testadmin"
        test_pass = "testpassword123"
        token = base64.b64encode(f"{test_user}:{test_pass}".encode()).decode()
        with patch.dict(
            "os.environ",
            {"METRICS_USERNAME": test_user, "METRICS_PASSWORD": test_pass},
        ):
            import app.routers.utility as utility_mod

            # Re-bind the module-level constants for this test
            orig_user = utility_mod.METRICS_USERNAME
            orig_pass = utility_mod.METRICS_PASSWORD
            utility_mod.METRICS_USERNAME = test_user
            utility_mod.METRICS_PASSWORD = test_pass
            try:
                res = client.get(
                    "/api/v1/system/telemetry",
                    headers={"Authorization": f"Basic {token}"},
                )
                assert res.status_code == 200
                data = res.json()
                assert data["status"] == "healthy"
                assert "ai_providers" in data
                assert "telemetry" in data
            finally:
                utility_mod.METRICS_USERNAME = orig_user
                utility_mod.METRICS_PASSWORD = orig_pass


class TestCodeToEnglish:
    """Tests for POST /api/code-to-english."""

    def test_valid_request(self, client):
        res = client.post(
            "/api/code-to-english",
            json={"raw_code": "print('hello')", "language": "python"},
        )
        print("STATUS:", res.status_code)
        print("CONTENT:", res.text)
        assert res.status_code == 200
        data = parse_sse_done(res)
        assert isinstance(data, list)
        assert len(data) > 0
        assert "id" in data[0]
        assert "code_snippet" in data[0]
        assert "english_translation" in data[0]

    def test_empty_code_rejected(self, client):
        res = client.post("/api/code-to-english", json={"raw_code": "", "language": "python"})
        assert res.status_code == 422

    def test_whitespace_only_rejected(self, client):
        res = client.post(
            "/api/code-to-english",
            json={"raw_code": "   \n  \t  ", "language": "python"},
        )
        assert res.status_code == 422

    def test_missing_language_rejected(self, client):
        res = client.post("/api/code-to-english", json={"raw_code": "print('hello')"})
        assert res.status_code == 422

    def test_missing_body_rejected(self, client):
        res = client.post("/api/code-to-english")
        assert res.status_code == 422


class TestGenerateFromEnglish:
    """Tests for POST /api/generate-from-english."""

    def test_valid_request(self, client):
        res = client.post(
            "/api/generate-from-english",
            json={"prompt": "a function that adds two numbers", "language": "python"},
        )
        assert res.status_code == 200
        data = res.json()
        assert isinstance(data, list)
        assert len(data) > 0

    def test_empty_prompt_rejected(self, client):
        res = client.post("/api/generate-from-english", json={"prompt": "", "language": "python"})
        assert res.status_code == 422

    def test_whitespace_prompt_rejected(self, client):
        res = client.post(
            "/api/generate-from-english",
            json={"prompt": "   \n  ", "language": "python"},
        )
        assert res.status_code == 422


class TestEnglishToCode:
    """Tests for POST /api/english-to-code."""

    def test_valid_update(self, client):
        res = client.post(
            "/api/english-to-code",
            json={
                "block_id": "block_1",
                "modified_english": "Print goodbye instead",
                "full_context": "print('hello')",
                "language": "python",
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "success"
        assert "updated_code" in data

    def test_empty_block_id_rejected(self, client):
        res = client.post(
            "/api/english-to-code",
            json={
                "block_id": "",
                "modified_english": "Print goodbye",
                "full_context": "print('hello')",
            },
        )
        assert res.status_code == 422


class TestCodeToCode:
    """Tests for POST /api/code-to-code."""

    def test_valid_translation(self, client):
        res = client.post(
            "/api/code-to-code",
            json={
                "raw_code": "print('hello')",
                "source_language": "python",
                "target_language": "javascript",
            },
        )
        assert res.status_code == 200
        data = parse_sse_done(res)
        assert isinstance(data, list)
        assert len(data) > 0

    def test_empty_code_rejected(self, client):
        res = client.post(
            "/api/code-to-code",
            json={
                "raw_code": "",
                "source_language": "python",
                "target_language": "javascript",
            },
        )
        assert res.status_code == 422

    def test_missing_target_rejected(self, client):
        res = client.post(
            "/api/code-to-code",
            json={"raw_code": "print('hello')", "source_language": "python"},
        )
        assert res.status_code == 422
