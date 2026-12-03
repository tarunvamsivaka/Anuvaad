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
        with patch(
            "app.repositories.privacy.get_preferences", new_callable=AsyncMock, side_effect=RuntimeError("db down")
        ):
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


class TestHistoryDispatchAndJsonFallback:
    def test_dispatch_history_uses_background_tasks_by_default(self, monkeypatch):
        from fastapi import BackgroundTasks

        from app.core.quota import save_translation_background
        from app.routers.translate.dependencies import dispatch_history

        monkeypatch.delenv("ENABLE_CELERY_WORKERS", raising=False)
        bg = BackgroundTasks()
        with patch("app.queue.tasks.save_translation_history_task.delay") as mock_celery:
            dispatch_history(
                bg,
                user_email="student@example.com",
                mode="Code → English",
                source_language="c",
                target_language="english",
                input_text="[ZDR-PROTECTED]",
                blocks=[{"id": "b1", "code_snippet": "int x=0;", "english_translation": "Sets x to 0"}],
                model_used="Groq GPT-OSS 120B",
            )
        mock_celery.assert_not_called()
        assert len(bg.tasks) == 1
        assert bg.tasks[0].func is save_translation_background

    @pytest.mark.asyncio
    async def test_get_completion_retries_without_response_format_on_400(self):
        from app.services.ai.completion import get_completion

        class JsonValidateError(Exception):
            status_code = 400

        ok_resp = MagicMock()
        ok_resp.choices = [
            MagicMock(
                message=MagicMock(
                    content='{"blocks":[{"id":"b1","code_snippet":"printf(\\"hi\\");","english_translation":"Prints hi"}]}'
                )
            )
        ]

        mock_groq = MagicMock()
        mock_groq.chat.completions.create = AsyncMock(side_effect=[JsonValidateError("json_validate_failed"), ok_resp])

        with (
            patch.dict("os.environ", {"GROQ_API_KEY": "test_key"}),
            patch("app.services.ai.check_and_track_groq_limits", new_callable=AsyncMock),
            patch("app.services.ai._get_groq_client", return_value=mock_groq),
        ):
            content, model_name = await get_completion(
                prompt='printf("hi\\n");',
                system_instruction="Explain",
                mode="explanation",
                response_format="json_object",
            )

        assert model_name == "Groq GPT-OSS 120B"
        assert "Prints hi" in content
        assert mock_groq.chat.completions.create.await_count == 2
        first_call = mock_groq.chat.completions.create.await_args_list[0].kwargs
        second_call = mock_groq.chat.completions.create.await_args_list[1].kwargs
        assert "response_format" in first_call
        assert "response_format" not in second_call

    def test_c_calculator_fenced_json_with_sliced_switch_case(self, client):
        c_code = """#include <stdio.h>
int main() {
    int op;
    double a, b;
    scanf("%d %lf %lf", &op, &a, &b);
    switch (op) {
        case 1:
            printf("%.2lf\\n", a + b);
            break;
        default:
            printf("Unknown\\n");
    }
    return 0;
}"""
        fenced_json = (
            "```json\n"
            + json.dumps(
                {
                    "summary": "A simple C calculator that reads two numbers and adds them when option 1 is chosen.",
                    "blocks": [
                        {
                            "id": "b1",
                            "code_snippet": "#include <stdio.h>",
                            "english_translation": "Loads standard input and output tools.",
                        },
                        {
                            "id": "b2",
                            "code_snippet": 'case 1:\n            printf("%.2lf\\n", a + b);\n            break;',
                            "english_translation": "If the user picks 1, prints the sum of the two numbers.",
                        },
                    ],
                }
            )
            + "\n```"
        )

        with patch(
            "app.routers.translate.code_to_english.get_completion",
            new_callable=AsyncMock,
            return_value=(fenced_json, "Groq GPT-OSS 120B"),
        ):
            res = client.post(
                "/api/v1/translate/code-to-english",
                json={"raw_code": c_code, "language": "c", "tone": "simple"},
            )

        assert res.status_code == 200
        data = res.json()
        assert "What this does:" in data["plain_english"]
        assert len(data["blocks"]) == 2

    def test_plain_text_non_json_fallback_returns_200(self, client):
        with patch(
            "app.routers.translate.code_to_english.get_completion",
            new_callable=AsyncMock,
            return_value=("This C program prints Hello World to the screen.", "OpenRouter Free"),
        ):
            res = client.post(
                "/api/v1/translate/code-to-english",
                json={"raw_code": 'printf("Hello World");', "language": "c", "tone": "simple"},
            )

        assert res.status_code == 200
        data = res.json()
        assert "Hello World" in data["plain_english"]
        assert data["blocks"][0]["code_snippet"] == 'printf("Hello World");'

    def test_code_to_english_example_tone(self, client):
        llm_payload = json.dumps(
            {
                "summary": "Example run: Suppose you enter 5 and 3. The program adds them together and prints 8.",
                "blocks": [
                    {
                        "id": "b1",
                        "code_snippet": "print(a + b)",
                        "english_translation": "Prints 8 when a is 5 and b is 3.",
                    }
                ],
            }
        )
        with patch(
            "app.routers.translate.code_to_english.get_completion",
            new_callable=AsyncMock,
            return_value=(llm_payload, "Groq GPT-OSS 120B"),
        ):
            res = client.post(
                "/api/v1/translate/code-to-english",
                json={"raw_code": "a = 5\nb = 3\nprint(a + b)", "language": "python", "tone": "example"},
            )

        assert res.status_code == 200
        data = res.json()
        assert data["tone"] == "example"
        assert "Example run:" in data["plain_english"]

    def test_health_omits_razorpay_when_enterprise_routers_off(self, client, monkeypatch):
        monkeypatch.setenv("ENABLE_ENTERPRISE_ROUTERS", "false")
        res = client.get("/api/health")
        assert res.status_code == 200
        data = res.json()
        assert "razorpay_configured" not in data
