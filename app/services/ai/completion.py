"""
app/services/ai/completion.py — Non-streaming completion routines and symbol contracts.
"""

from __future__ import annotations

import asyncio
import json
import os
import sys
import time
from contextlib import contextmanager
from typing import Any

from fastapi import HTTPException
from openai import AsyncOpenAI

from app.core.config import LLM_TIMEOUT, logger, metrics
from app.core.quota import check_and_track_groq_limits
from app.services.ai.caching import (
    _clean_json_response,
    find_stale_translation,
)
from app.services.ai.clients import (
    _get_cerebras_client,
    _get_deepseek_client,
    _get_gemini_client,
    _get_groq_client,
    _get_nvidia_client,
    _get_openrouter_client,
)
from app.services.ai.prompts import (
    SYSTEM_INSTRUCTION,
)

try:
    import sentry_sdk

    _SENTRY_AVAILABLE = True
except ImportError:
    _SENTRY_AVAILABLE = False


@contextmanager
def _nullctx():
    yield None


def _gw(name: str, fallback: Any) -> Any:
    mod = sys.modules.get("app.services.ai")
    if mod and hasattr(mod, name):
        return getattr(mod, name)
    return fallback


async def _inject_symbol_contract(system_instruction: str, code: str, language: str) -> str:
    """
    Sprint 1 wiring: parse code with AST parser to extract function/class symbols.
    Appends an AST Symbol Preservation contract to the system prompt.
    Fails safely — if parsing raises or yields no symbols, returns instruction unchanged.
    """
    if not language or language.lower() not in ("python", "go", "typescript", "javascript"):
        return system_instruction

    try:
        from app.services.ast_parser import analyze, is_language_supported

        if not await asyncio.to_thread(is_language_supported, language):
            return system_instruction

        summary = await asyncio.to_thread(analyze, code, language)
        if not summary or (not summary.functions and not summary.classes):
            return system_instruction

        fn_names = [f.name for f in summary.functions]
        cls_names = [c.name for c in summary.classes]

        lines = [
            "\n\n[AST SYMBOL CONTRACT — STRICT PRESERVATION REQUIRED]",
            "The source code defines the following symbols that MUST be preserved:",
        ]
        if fn_names:
            lines.append(f"- Functions/methods: {', '.join(fn_names)}")
        if cls_names:
            lines.append(f"- Classes/interfaces: {', '.join(cls_names)}")
        lines.append(
            "In your translation, you must accurately account for every symbol above. "
            "Do NOT rename, omit, or hallucinate symbols not present in the source."
        )

        return system_instruction + "\n".join(lines)
    except Exception as e:
        logger.warning(f"AST symbol injection skipped: {e}")
        return system_instruction


async def get_completion(
    prompt: str,
    system_instruction: str = SYSTEM_INSTRUCTION,
    mode: str = "code-to-english",
    use_r1: bool = False,
    response_format: str | None = None,
    max_tokens: int = 1500,
    source_language: str = "",
    explanation_depth: str = "dev",
    ephemeral: bool = False,
    user_llm_key: str | None = None,
    fast_path: bool = False,
    temperature: float | None = None,
    prefer_long_context: bool = False,
) -> tuple[str, str]:
    """Router for multi-tier LLM models.

    Iterates through candidate providers (BYOK -> Cerebras -> Gemini -> DeepSeek -> Groq -> OpenRouter)
    until a successful completion is returned, providing resilient fault-tolerance.
    """
    candidates: list[dict] = []

    # 1. BYOK Key if supplied
    if user_llm_key and user_llm_key.strip():
        k = user_llm_key.strip()
        if k.startswith("gsk_"):
            candidates.append(
                {
                    "client": AsyncOpenAI(api_key=k, base_url="https://api.groq.com/openai/v1"),
                    "model": "llama-3.3-70b-versatile",
                    "name": "BYOK Groq Llama 3.3",
                }
            )
            candidates.append(
                {
                    "client": AsyncOpenAI(api_key=k, base_url="https://api.groq.com/openai/v1"),
                    "model": "llama-3.1-8b-instant",
                    "name": "BYOK Groq Llama 3.1 8B",
                }
            )
        elif k.startswith("sk-") and not k.startswith("AIzaSy"):
            candidates.append(
                {
                    "client": AsyncOpenAI(api_key=k, base_url="https://api.openai.com/v1"),
                    "model": "gpt-4o-mini",
                    "name": "BYOK OpenAI",
                }
            )
        else:
            candidates.append(
                {
                    "client": AsyncOpenAI(
                        api_key=k, base_url="https://generativelanguage.googleapis.com/v1beta/openai/"
                    ),
                    "model": "gemini-2.0-flash",
                    "name": "BYOK Gemini 2.0 Flash",
                }
            )
            candidates.append(
                {
                    "client": AsyncOpenAI(
                        api_key=k, base_url="https://generativelanguage.googleapis.com/v1beta/openai/"
                    ),
                    "model": "gemini-1.5-flash",
                    "name": "BYOK Gemini 1.5 Flash",
                }
            )

    # 2. Groq Primary & Fallback (Standard Free Tier)
    groq_candidates: list[dict] = []
    groq_api_key = os.getenv("GROQ_API_KEY")
    if groq_api_key or not candidates:
        try:
            await _gw("check_and_track_groq_limits", check_and_track_groq_limits)(
                prompt, expected_output_tokens=max_tokens
            )
            groq_client = _gw("_get_groq_client", _get_groq_client)()
            groq_120b = {
                "client": groq_client,
                "model": "openai/gpt-oss-120b",
                "name": "Groq GPT-OSS 120B (fallback)" if fast_path else "Groq GPT-OSS 120B",
                "json_mode": True,
                "extra_kwargs": {"reasoning_effort": "low"},
            }
            groq_20b = {
                "client": groq_client,
                "model": "openai/gpt-oss-20b",
                "name": "Groq GPT-OSS 20B" if fast_path else "Groq GPT-OSS 20B (fallback)",
                "json_mode": True,
                "extra_kwargs": {"reasoning_effort": "low"},
            }
            if fast_path:
                groq_candidates.extend([groq_20b, groq_120b])
            else:
                groq_candidates.extend([groq_120b, groq_20b])
        except Exception as groq_limit_err:
            logger.warning("Groq skipped (%s); falling through to next provider", type(groq_limit_err).__name__)

    # 3. Gemini Candidate
    gemini_candidate: dict | None = None
    gemini_client = _gw("_get_gemini_client", _get_gemini_client)()
    if gemini_client:
        gemini_candidate = {
            "client": gemini_client,
            "model": "gemini-3.5-flash-lite",
            "name": "Google Gemini 3.5 Flash-Lite",
            "json_mode": True,
        }

    if prefer_long_context and gemini_candidate is not None:
        candidates.append(gemini_candidate)
        candidates.extend(groq_candidates)
    else:
        candidates.extend(groq_candidates)
        if gemini_candidate is not None:
            candidates.append(gemini_candidate)

    # 4. NVIDIA NIM Fallback
    nvidia_client = _gw("_get_nvidia_client", _get_nvidia_client)()
    if nvidia_client:
        candidates.append(
            {
                "client": nvidia_client,
                "model": "nvidia/nemotron-3.5-lightning-30b-a3b",
                "name": "NVIDIA NIM Nemotron 3.5 Lightning 30B",
                "json_mode": False,
            }
        )

    # 5. OpenRouter Fallback
    openrouter_client = _gw("_get_openrouter_client", _get_openrouter_client)()
    if openrouter_client:
        candidates.append(
            {
                "client": openrouter_client,
                "model": "openrouter/free",
                "name": "OpenRouter Free",
                "json_mode": False,
            }
        )

    # 6. Optional Cerebras / DeepSeek fallback only when explicitly enabled
    if os.getenv("ENABLE_EXTENDED_PROVIDERS", "false").lower() in ("true", "1", "yes"):
        cerebras_client = _gw("_get_cerebras_client", _get_cerebras_client)()
        if cerebras_client:
            candidates.append(
                {
                    "client": cerebras_client,
                    "model": "llama3.3-70b",
                    "name": "Cerebras Llama 3.3 70B",
                    "json_mode": True,
                }
            )

        deepseek_client = _gw("_get_deepseek_client", _get_deepseek_client)()
        if deepseek_client:
            candidates.append(
                {
                    "client": deepseek_client,
                    "model": "deepseek-reasoner" if use_r1 else "deepseek-chat",
                    "name": "DeepSeek API",
                    "json_mode": True,
                }
            )

    if not candidates:
        raise HTTPException(status_code=500, detail="No LLM providers configured.")

    # Sprint 1 wiring: inject AST symbol contract into system prompt for supported source languages
    augmented_system = await _inject_symbol_contract(system_instruction, prompt, source_language)

    messages = [
        {"role": "system", "content": augmented_system},
        {"role": "user", "content": prompt},
    ]

    effective_max_tokens = min(max_tokens, 4000) if mode == "explanation" else min(max_tokens, 2000)
    kwargs: dict[str, Any] = {"max_tokens": effective_max_tokens}
    if temperature is not None and not use_r1:
        kwargs["temperature"] = temperature
    if response_format == "json_object" and not use_r1:
        kwargs["response_format"] = {"type": "json_object"}

    metrics_obj = _gw("metrics", metrics)

    def _is_truncated_or_invalid_json(content: str, finish_reason: Any) -> bool:
        if finish_reason == "length":
            return True
        stripped = (content or "").strip()
        if stripped.startswith(("{", "[")):
            try:
                json.loads(stripped)
            except (json.JSONDecodeError, TypeError, ValueError):
                return True
        return False

    async def _invoke_candidate(cand: dict, call_kwargs: dict, candidate_timeout: float) -> tuple[str, Any]:
        with (
            sentry_sdk.start_span(
                op="llm.completion",
                description=f"LLM: {cand['name']}",
            )
            if _SENTRY_AVAILABLE
            else _nullctx()
        ) as span:
            if _SENTRY_AVAILABLE and span:
                span.set_tag("llm.provider", cand["name"])
                span.set_tag("llm.model", cand["model"])
                span.set_tag("llm.mode", mode)
            response = await asyncio.wait_for(
                cand["client"].chat.completions.create(model=cand["model"], messages=messages, **call_kwargs),
                timeout=candidate_timeout,
            )
        choice = response.choices[0]
        finish_reason = getattr(choice, "finish_reason", None)
        return _clean_json_response(choice.message.content), finish_reason

    overall_deadline = time.monotonic() + 90.0

    for idx, cand in enumerate(candidates):
        has_more_candidates = idx < len(candidates) - 1
        remaining = overall_deadline - time.monotonic()
        if remaining <= 1.0:
            logger.warning("AI failover overall deadline reached; aborting remaining providers")
            break
        candidate_timeout = min(float(LLM_TIMEOUT), 25.0, max(5.0, remaining))

        cand_kwargs = dict(kwargs)
        if cand.get("extra_kwargs"):
            cand_kwargs.update(cand["extra_kwargs"])
        if not cand.get("json_mode", True):
            cand_kwargs.pop("response_format", None)
        try:
            content, finish_reason = await _invoke_candidate(cand, cand_kwargs, candidate_timeout)
            if (
                response_format == "json_object"
                and not use_r1
                and _is_truncated_or_invalid_json(content, finish_reason)
            ):
                if has_more_candidates:
                    logger.warning(
                        "Provider %s returned truncated/invalid JSON (finish_reason=%s); failing over",
                        cand["name"],
                        finish_reason,
                    )
                    await metrics_obj.record_model_call(cand["model"], is_error=True)
                    continue
            await metrics_obj.record_model_call(cand["model"])
            return content, cand["name"]
        except TimeoutError:
            await metrics_obj.record_model_call(cand["model"], is_error=True)
            logger.warning("LLM API Timeout after %.1fs on %s; falling through", candidate_timeout, cand["name"])
        except Exception as cand_e:
            status_code = getattr(cand_e, "status_code", None)
            err_str = str(cand_e).lower()
            should_retry_reasoning = "reasoning_effort" in cand_kwargs and "reasoning_effort" in err_str
            should_retry_json = "response_format" in cand_kwargs and (
                status_code == 400 or "json_validate_failed" in err_str
            )
            if should_retry_reasoning or should_retry_json:
                remaining_retry = overall_deadline - time.monotonic()
                if remaining_retry <= 1.0:
                    logger.warning("AI failover overall deadline reached before retry; aborting remaining providers")
                    break
                retry_timeout = min(float(LLM_TIMEOUT), 25.0, max(5.0, remaining_retry))
                retry_kwargs = dict(cand_kwargs)
                if should_retry_reasoning:
                    retry_kwargs.pop("reasoning_effort", None)
                if should_retry_json:
                    retry_kwargs.pop("response_format", None)
                logger.warning(
                    "Provider %s returned %s; retrying with stripped optional params",
                    cand["name"],
                    status_code or type(cand_e).__name__,
                )
                try:
                    content, finish_reason = await _invoke_candidate(cand, retry_kwargs, retry_timeout)
                    if (
                        response_format == "json_object"
                        and not use_r1
                        and _is_truncated_or_invalid_json(content, finish_reason)
                    ):
                        if has_more_candidates:
                            logger.warning(
                                "Provider %s retry returned truncated/invalid JSON (finish_reason=%s); failing over",
                                cand["name"],
                                finish_reason,
                            )
                            await metrics_obj.record_model_call(cand["model"], is_error=True)
                            continue
                    await metrics_obj.record_model_call(cand["model"])
                    return content, cand["name"]
                except Exception as retry_err:
                    await metrics_obj.record_model_call(cand["model"], is_error=True)
                    logger.warning(
                        "Provider %s retry failed (%s); falling through",
                        cand["name"],
                        type(retry_err).__name__,
                    )
                    continue

            await metrics_obj.record_model_call(cand["model"], is_error=True)
            logger.warning(
                "Provider %s failed (%s, status=%s); falling through",
                cand["name"],
                type(cand_e).__name__,
                status_code,
            )

    if not ephemeral:
        find_stale_fn = _gw("find_stale_translation", find_stale_translation)
        stale_result = await find_stale_fn(None, prompt, "code", mode, mode)
        if stale_result:
            logger.info("get_completion fallback: returning stale recovery result")
            return json.dumps({"blocks": stale_result}), "stale_recovery"

    raise HTTPException(
        status_code=500,
        detail="Translation failed on all providers. Please try again.",
    )
