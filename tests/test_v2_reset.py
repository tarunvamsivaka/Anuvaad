"""Tests for Anuvaad V2 Lightweight Reset backend changes."""

from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


class TestPrivacyDefaults:
    @pytest.mark.asyncio
    async def test_get_preferences_defaults_true_when_missing(self):
        from app.repositories import privacy

        mock_result = MagicMock()
        mock_result.scalars.return_value.first.return_value = None
        mock_session = AsyncMock()
        mock_session.execute = AsyncMock(return_value=mock_result)
        mock_session.__aenter__ = AsyncMock(return_value=mock_session)
        mock_session.__aexit__ = AsyncMock(return_value=False)

        with patch("app.repositories.privacy.AsyncSessionLocal", return_value=mock_session):
            prefs = await privacy.get_preferences("newuser@example.com")

        assert prefs == {"cloud_processing": True, "code_history": True}

    @pytest.mark.asyncio
    async def test_may_store_code_history_defaults_true_for_authenticated_user(self, monkeypatch):
        from app.repositories import privacy

        monkeypatch.delenv("TESTING", raising=False)
        with patch("app.repositories.privacy.get_preferences", new_callable=AsyncMock, side_effect=RuntimeError("db down")):
            allowed = await privacy.may_store_code_history("student@example.com")
        assert allowed is True

        anon_allowed = await privacy.may_store_code_history("")
        assert anon_allowed is False


class TestEnterpriseRoutersGated:
    def test_enterprise_routes_return_404_by_default(self, client):
        for path in ("/api/v1/workspaces", "/api/v1/billing/status", "/api/v1/github/repos"):
            res = client.get(path)
            assert res.status_code in (404, 405), f"Expected {path} to be gated, got {res.status_code}"


class TestV2TranslateEndpoints:
    def test_code_to_english_v2_simple_tone(self, client):
        llm_payload = json.dumps(
            {
                "summary": "This keeps track of a player's score and adds 10 points.",
                "blocks": [
                    {
                        "id": "block_1",
                        "code_snippet": "score = 0",
                        "english_translation": "Starts the player's score at 0.",
                    },
                    {
                        "id": "block_2",
                        "code_snippet": "score += 10",
                        "english_translation": "Adds 10 points to the score.",
                    },
                ],
            }
        )
        with (
            patch(
                "app.routers.translate.code_to_english.get_completion",
                new_callable=AsyncMock,
                return_value=(llm_payload, "llama-3.3-70b-versatile"),
            ),
            patch(
                "app.routers.translate.code_to_english.require_valid_generated_blocks",
                new_callable=AsyncMock,
                return_value=None,
            ),
        ):
            res = client.post(
                "/api/v1/translate/code-to-english",
                json={"raw_code": "score = 0\nscore += 10", "language": "python", "tone": "simple"},
            )

        assert res.status_code == 200
        data = res.json()
        assert data["tone"] == "simple"
        assert "What this does:" in data["plain_english"]
        assert "Step by step:" in data["plain_english"]
        assert "1. Starts the player's score at 0." in data["plain_english"]
        assert "2. Adds 10 points to the score." in data["plain_english"]
        assert len(data["blocks"]) == 2

    def test_translate_sync_v2_simple_payload(self, client):
        llm_payload = json.dumps(
            {
                "updated_code": "score = 0\nscore += 25",
                "blocks": [
                    {
                        "id": "block_1",
                        "code_snippet": "score = 0",
                        "english_translation": "Starts the player's score at 0.",
                    },
                    {
                        "id": "block_2",
                        "code_snippet": "score += 25",
                        "english_translation": "Adds 25 points to the score.",
                    },
                ],
            }
        )
        with patch(
            "app.routers.translate.english_to_code.get_completion",
            new_callable=AsyncMock,
            return_value=(llm_payload, "llama-3.3-70b-versatile"),
        ):
            res = client.post(
                "/api/v1/translate/sync",
                json={
                    "original_code": "score = 0\nscore += 10",
                    "updated_english": "Start score at 0, then add 25 points.",
                    "language": "python",
                },
            )

        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "success"
        assert data["updated_code"] == "score = 0\nscore += 25"
        assert len(data["blocks"]) == 2
