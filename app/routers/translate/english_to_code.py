import asyncio
import json
from typing import TYPE_CHECKING

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import JSONResponse

from app.core.audit import generate_audit_receipt
from app.core.auth import get_optional_user_email_from_request
from app.core.cache import cache, cache_key
from app.core.config import logger, metrics
from app.core.quota import (
    enforce_quotas_and_protection,
    record_successful_completion,
)
from app.core.rate_limit import rate_limiter
from app.models.schemas import (
    EnglishUpdatePayload,
    GeneratePayload,
    SimpleSyncPayload,
    SyncEnglishToCodePayload,
)
from app.repositories.privacy import may_store_code_history
from app.services.ai import (
    SYNC_SYSTEM_INSTRUCTION,
    SYSTEM_INSTRUCTION,
    find_stale_translation,
    get_completion,
    normalize_blocks,
)
from app.services.ai.caching import _clean_json_response

from .dependencies import dispatch_history as _dispatch_history
from .dependencies import sanitise_input, validate_code_input

if TYPE_CHECKING:
    from app.services.ast_parser import TranslationVerification

router = APIRouter()


async def _require_valid_generated_code(code: str, language: str) -> "TranslationVerification":
    """Reject generated code unless Tree-sitter can validate its syntax.

    Returns the verification result so callers that expose verification metadata
    do not need to bypass this fail-closed gate.
    """
    try:
        from app.services.ast_parser import is_language_supported, verify_translation

        supported = await asyncio.to_thread(is_language_supported, language)
        if not supported:
            raise HTTPException(status_code=422, detail="Syntax validation is unavailable for this language.")
        verification = await asyncio.to_thread(verify_translation, "", "english", code, language)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("Generated code validation failed for %s (%s)", language, type(exc).__name__)
        raise HTTPException(status_code=422, detail="Generated code could not be validated. Please retry.") from exc

    if verification.has_parse_errors_in_target:
        logger.warning("Generated code did not pass syntax validation for %s", language)
        raise HTTPException(status_code=422, detail="Generated code did not pass syntax validation. Please retry.")

    return verification


@router.post("/generate-from-english")
async def function_generate_from_english(
    request: Request,
    payload: GeneratePayload,
    background_tasks: BackgroundTasks,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    validate_code_input(payload.prompt)
    payload.prompt = sanitise_input(payload.prompt, mode="generate-from-english", email=email)

    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
        request, email, len(payload.prompt)
    )

    tier = "pro" if is_pro else "free"
    use_r1 = is_pro
    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()
    is_ephemeral = privacy_mode == "ephemeral" or not (email and await may_store_code_history(email))

    audit_receipt = generate_audit_receipt(email or "anonymous", payload.prompt)
    response_headers = {
        "X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"],
    }
    if is_ephemeral:
        response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

    model_name = "deepseek-reasoner" if use_r1 else "standard"
    key = cache_key(payload.prompt, payload.language, "generate-from-english", model_name)

    if not is_ephemeral:
        cached = await cache.get(key)
        if cached:
            cached_code = "\n".join(block.get("code_snippet", "") for block in cached if isinstance(block, dict))
            try:
                await _require_valid_generated_code(cached_code, payload.language)
            except HTTPException as validation_error:
                if "did not pass syntax validation" not in str(validation_error.detail):
                    raise
                logger.warning("Discarding cached code that failed syntax validation for %s", payload.language)
                await cache.delete(key)
                cached = None

        if cached:
            await metrics.record_cache_hit()
            if email:
                await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="English → Code",
                    source_language="english",
                    target_language=payload.language,
                    input_text=f"[ZDR-PROTECTED: {len(payload.prompt)} chars | english → {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=cached,
                    model_used=model_name,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )
            return JSONResponse(content=cached, headers=response_headers)

    await metrics.record_cache_miss()

    user_prompt = f"Programming Language: {payload.language}\n\nUser Request:\n{payload.prompt}\n\nFirst, generate the complete, working code to satisfy this request. Then, analyze your generated code and break it down into logical blocks using the system instructions."

    user_llm_key = request.headers.get("X-User-LLM-Key")
    if user_llm_key and user_llm_key.strip():
        deduct_credit_flag = False

    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction=SYSTEM_INSTRUCTION,
            mode="explanation",
            response_format="json_object",
            use_r1=use_r1,
            source_language="",  # English text is the source — no AST contract
            ephemeral=is_ephemeral,
            user_llm_key=user_llm_key,
        )
        raw = _parse_sync_response(response_text)
        result = normalize_blocks(raw, model_used=model_used, tier=tier)
        generated_code = "\n".join(block.get("code_snippet", "") for block in result if isinstance(block, dict))
        await _require_valid_generated_code(generated_code, payload.language)

        if not is_ephemeral:
            await cache.put(key, result, 86400 * 7)

        if email:
            await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
            if not is_ephemeral:
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="English → Code",
                    source_language="english",
                    target_language=payload.language,
                    input_text=f"[ZDR-PROTECTED: {len(payload.prompt)} chars | english → {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=result,
                    model_used=model_used,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )

        if is_ephemeral:
            del user_prompt
            del response_text
            del raw

        return JSONResponse(content=result, headers=response_headers)
    except Exception as e:
        logger.error("Generate from English failed", error_type=type(e).__name__)
        if is_ephemeral:
            if isinstance(e, HTTPException):
                raise e
            raise HTTPException(
                status_code=503, detail="Code generation is temporarily unavailable. Please retry."
            ) from e
        stale_result = await find_stale_translation(
            email,
            payload.prompt,
            payload.language,
            "generate-from-english",
            "English → Code",
        )
        if stale_result:
            if email:
                await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="English → Code",
                    source_language="english",
                    target_language=payload.language,
                    input_text=f"[ZDR-PROTECTED: {len(payload.prompt)} chars | english → {payload.language}]",
                    input_hash=audit_receipt["sha256_input_hash"],
                    blocks=stale_result,
                    model_used=model_name,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )
            return stale_result

        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Code generation failed. Please try again.")


@router.post("/english-to-code", dependencies=[Depends(rate_limiter(10, 60))])
async def function_update_to_code(
    request: Request,
    payload: EnglishUpdatePayload,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    # SEC-06: Sanitise all free-text fields before sending to LLM
    payload.modified_english = sanitise_input(payload.modified_english, mode="english-to-code", email=email)
    if payload.full_context:
        payload.full_context = sanitise_input(payload.full_context, mode="english-to-code/context", email=email)
    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
        request, email, len(payload.modified_english)
    )
    is_ephemeral = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower() == "ephemeral" or not (
        email and await may_store_code_history(email)
    )
    user_prompt = f"You are an expert programmer. The user is modifying a specific part of their code based on an English instruction. Here is the full context of the code: {payload.full_context}. The user wants to change the block identified as {payload.block_id} to do the following: '{payload.modified_english}'. Generate ONLY the new raw programming syntax required to fulfill this specific instruction. Do not include markdown formatting, backticks, or explanations. Return strictly the raw code."

    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction="You are an expert programmer. Only output raw code without markdown formatting.",
            mode="translation",
            response_format="text",
            ephemeral=is_ephemeral,
        )
        await _require_valid_generated_code(response_text.strip(), payload.language)
        if email:
            await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)

        audit_receipt = generate_audit_receipt(email or "anonymous", payload.modified_english)
        response_headers = {"X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"]}
        if is_ephemeral:
            response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"
        return JSONResponse(
            content={
                "status": "success",
                "updated_code": response_text.strip(),
                "model_used": model_used,
            },
            headers=response_headers,
        )
    except Exception as e:
        if isinstance(e, HTTPException):
            raise e
        logger.error("Code update failed (%s)", type(e).__name__)
        raise HTTPException(status_code=500, detail="Code update failed. Please try again.")


@router.post("/sync-english-to-code")
async def function_sync_english_to_code(
    request: Request,
    payload: SyncEnglishToCodePayload,
    background_tasks: BackgroundTasks,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    # SEC-07: Sanitise every block's english_translation before sending to LLM
    for block in payload.blocks:
        block.english_translation = sanitise_input(block.english_translation, mode="sync-english-to-code", email=email)

    char_count = sum(len(b.code_snippet) for b in payload.blocks)
    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(request, email, char_count)

    tier = "pro" if is_pro else "free"
    use_r1 = is_pro
    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()
    is_ephemeral = privacy_mode == "ephemeral" or not (email and await may_store_code_history(email))

    blocks_formatted = []
    for b in payload.blocks:
        blocks_formatted.append(
            {
                "id": b.id,
                "code_snippet": b.code_snippet,
                "english_translation": b.english_translation,
            }
        )

    instructions_suffix = (
        f"\n\n[CORPORATE STANDARDS / CUSTOM INSTRUCTIONS: {payload.custom_instructions}]"
        if payload.custom_instructions
        else ""
    )
    user_prompt = f"Programming Language: {payload.language}\n\nBlocks to Sync:\n{json.dumps(blocks_formatted, indent=2)}{instructions_suffix}"

    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction=SYNC_SYSTEM_INSTRUCTION,
            mode="translation",
            response_format="json_object",
            use_r1=use_r1,
            source_language=payload.language,  # inject contract for the target language
            ephemeral=is_ephemeral,
        )

        raw = _parse_sync_response(response_text)
        updated_code = raw.get("updated_code", "")
        raw_blocks = raw.get("blocks", [])

        normalized_blocks = normalize_blocks(raw_blocks, model_used=model_used, tier=tier)

        # Use the same fail-closed gate as every code-generation endpoint.
        # In particular, an unavailable target grammar must never be treated as
        # a successful validation merely because it reports no parse errors.
        vr = await _require_valid_generated_code(updated_code, payload.language)
        verification_meta = {
            "structural_similarity": round(vr.structural_similarity, 3),
            "has_parse_errors": vr.has_parse_errors_in_target,
            "warnings": vr.warnings,
        }

        audit_receipt = generate_audit_receipt(email or "anonymous", updated_code or user_prompt)
        response_headers = {
            "X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"],
        }
        if is_ephemeral:
            response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

        if email:
            await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
            if not is_ephemeral:
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Two-Way Sync",
                    source_language=payload.language,
                    target_language="english",
                    input_text=(f"[ZDR-PROTECTED: {len(updated_code)} chars | {payload.language}→english]"),
                    input_hash=audit_receipt["audit_digest"],
                    blocks=normalized_blocks,
                    model_used=model_used,
                    workspace_id=payload.workspace_id,
                    session_id=payload.session_id,
                    repository_name=payload.repository_name,
                    file_path=payload.file_path,
                )

        return JSONResponse(
            content={
                "status": "success",
                "updated_code": updated_code,
                "blocks": normalized_blocks,
                "model_used": model_used,
                "verification": verification_meta,
            },
            headers=response_headers,
        )
    except Exception as e:
        logger.error("Sync English to Code failed (%s)", type(e).__name__)
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail="Synchronization failed. Please try again.")


def _parse_sync_response(response_text: str) -> dict | list:
    """Safely parse fenced or prose-wrapped JSON returned by fallback providers."""
    import re

    cleaned = _clean_json_response(response_text or "")
    candidates = [cleaned]
    obj_match = re.search(r"\{[\s\S]*\}", cleaned)
    if obj_match:
        candidates.append(obj_match.group(0))
    arr_match = re.search(r"\[[\s\S]*\]", cleaned)
    if arr_match:
        candidates.append(arr_match.group(0))

    for candidate in candidates:
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, (dict, list)):
                return parsed
        except (json.JSONDecodeError, TypeError, ValueError):
            continue
    raise ValueError("Sync response did not contain a valid JSON object or array.")


@router.post("/translate/sync", dependencies=[Depends(rate_limiter(20, 60))])
async def translate_sync_v2(
    request: Request,
    payload: SimpleSyncPayload | SyncEnglishToCodePayload,
    background_tasks: BackgroundTasks,
    email: str | None = Depends(get_optional_user_email_from_request),
):
    """V2 Two-Way Sync endpoint accepting { original_code, updated_english, language } or blocks."""
    if isinstance(payload, SyncEnglishToCodePayload):
        return await function_sync_english_to_code(request, payload, background_tasks, email)

    validate_code_input(payload.original_code)
    payload.original_code = sanitise_input(payload.original_code, mode="sync-english-to-code", email=email)
    payload.updated_english = sanitise_input(payload.updated_english, mode="sync-english-to-code", email=email)

    is_pro, daily_limit, deduct_credit_flag, cooldown = await enforce_quotas_and_protection(
        request, email, len(payload.original_code) + len(payload.updated_english)
    )

    privacy_mode = request.headers.get("X-Anuvaad-Privacy-Mode", "").lower()
    is_ephemeral = privacy_mode == "ephemeral" or not (email and await may_store_code_history(email))

    user_prompt = (
        f"Programming Language: {payload.language}\n\n"
        f"Original Code:\n{payload.original_code}\n\n"
        f"Updated Plain English Instructions:\n{payload.updated_english}\n\n"
        "Rewrite the code so it accurately implements the Updated Plain English Instructions while keeping unmodified parts clean and valid. "
        "Return a JSON object with 'updated_code' (string) and 'blocks' (array of {id, code_snippet, english_translation})."
    )

    try:
        response_text, model_used = await get_completion(
            prompt=user_prompt,
            system_instruction=SYNC_SYSTEM_INSTRUCTION,
            mode="translation",
            response_format="json_object",
            use_r1=False,
            source_language=payload.language,
            ephemeral=is_ephemeral,
            temperature=0.1,
        )

        raw = _parse_sync_response(response_text)
        updated_code = raw.get("updated_code", "")
        raw_blocks = raw.get("blocks", [])
        normalized_blocks = normalize_blocks(raw_blocks, model_used=model_used, tier="free")

        vr = await _require_valid_generated_code(updated_code, payload.language)
        verification_meta = {
            "structural_similarity": round(vr.structural_similarity, 3),
            "has_parse_errors": vr.has_parse_errors_in_target,
            "warnings": vr.warnings,
        }

        audit_receipt = generate_audit_receipt(email or "anonymous", updated_code or user_prompt)
        response_headers = {"X-Anuvaad-Audit-Digest": audit_receipt["audit_digest"]}
        if is_ephemeral:
            response_headers["X-Anuvaad-Privacy"] = "ephemeral; application-history-and-cache-skipped"

        if email:
            await record_successful_completion(email, is_pro, deduct_credit_flag, cooldown)
            if not is_ephemeral:
                _dispatch_history(
                    background_tasks,
                    user_email=email,
                    mode="Two-Way Sync",
                    source_language=payload.language,
                    target_language="english",
                    input_text=f"[ZDR-PROTECTED: {len(updated_code)} chars | {payload.language}→english]",
                    input_hash=audit_receipt["audit_digest"],
                    blocks=normalized_blocks,
                    model_used=model_used,
                )

        return JSONResponse(
            content={
                "status": "success",
                "updated_code": updated_code,
                "blocks": normalized_blocks,
                "model_used": model_used,
                "verification": verification_meta,
            },
            headers=response_headers,
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error("V2 Sync English to Code failed (%s)", type(e).__name__)
        raise HTTPException(status_code=500, detail="Synchronization failed. Please try again.") from e
