"""Tests for self-healing compiler/linter agent with real AI completion interface.

Validates ARCH-04 remediation in app/services/sandbox/self_healing_agent.py.
"""

from unittest.mock import AsyncMock, patch

import pytest

from app.services.sandbox.compiler_runner import CompilationResult
from app.services.sandbox.self_healing_agent import SelfHealingAgent


class TestSelfHealingAgentAIRepair:
    """Verify that when compilation/validation fails, SelfHealingAgent invokes AI repair."""

    @pytest.mark.asyncio
    async def test_self_healing_invokes_ai_repair_loop(self):
        agent = SelfHealingAgent(max_retries=1)

        fail_result = CompilationResult(
            success=False,
            exit_code=1,
            language="python",
            runner_used="ast_validator",
            error_summary="SyntaxError: invalid syntax",
            stderr="line 1: unexpected token",
        )
        success_result = CompilationResult(
            success=True,
            exit_code=0,
            language="python",
            runner_used="ast_validator",
            error_summary=None,
        )

        with (
            patch(
                "app.services.sandbox.compiler_runner.SandboxedCompilerRunner.validate_code",
                new_callable=AsyncMock,
                side_effect=[fail_result, success_result],
            ),
            patch(
                "app.services.ai.get_completion",
                new_callable=AsyncMock,
                return_value=("def fixed_function(): return 42", "Groq Llama 3.3"),
            ) as mock_get_completion,
        ):
            outcome = await agent.verify_and_heal(
                candidate_code="def broken_function(: return 42",
                target_language="python",
                source_language="javascript",
                source_code="function brokenFunction() { return 42; }",
            )

            assert outcome.verified is True
            assert outcome.final_code == "def fixed_function(): return 42"
            assert outcome.attempts == 2
            mock_get_completion.assert_awaited_once()
            call_kwargs = mock_get_completion.call_args.kwargs
            assert call_kwargs["mode"] == "self_heal"
            assert call_kwargs["response_format"] == "text"
            assert call_kwargs["ephemeral"] is True
