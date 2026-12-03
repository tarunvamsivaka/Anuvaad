from typing import Literal

from pydantic import BaseModel, Field, field_validator


class CodePayload(BaseModel):
    raw_code: str = Field(..., min_length=1, max_length=50000)
    language: str = Field(..., min_length=1, max_length=30)
    workspace_id: str | None = None
    # access_token removed — auth is via Authorization header (BACK-06)
    session_id: str | None = None
    repository_name: str | None = None
    file_path: str | None = None
    model: str | None = None
    depth: Literal["tldr", "dev", "audit"] | None = None
    tone: Literal["simple", "student", "example"] | None = None

    @field_validator("raw_code")
    @classmethod
    def raw_code_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Code cannot be empty or whitespace only")
        return v

    @field_validator("language")
    @classmethod
    def language_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return v.strip().lower()


class EnglishUpdatePayload(BaseModel):
    block_id: str = Field(..., min_length=1, max_length=50)
    modified_english: str = Field(..., min_length=1, max_length=5000)
    full_context: str = Field(..., min_length=1, max_length=10000)
    language: str = Field(..., min_length=1, max_length=30)

    @field_validator("language")
    @classmethod
    def language_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return value.strip().lower()


class GeneratePayload(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=5000)
    language: str = Field(..., min_length=1, max_length=30)
    workspace_id: str | None = None
    # access_token removed — auth is via Authorization header (BACK-06)
    session_id: str | None = None
    repository_name: str | None = None
    file_path: str | None = None
    model: str | None = None

    @field_validator("prompt")
    @classmethod
    def prompt_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Prompt cannot be empty or whitespace only")
        return v

    @field_validator("language")
    @classmethod
    def language_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return v.strip().lower()


class CodeToCodePayload(BaseModel):
    raw_code: str = Field(..., min_length=1, max_length=50000)
    source_language: str = Field(..., min_length=1, max_length=30)
    target_language: str = Field(..., min_length=1, max_length=30)
    workspace_id: str | None = None
    # access_token removed — auth is via Authorization header (BACK-06)
    session_id: str | None = None
    repository_name: str | None = None
    file_path: str | None = None
    model: str | None = None
    verify: bool = False

    @field_validator("raw_code")
    @classmethod
    def raw_code_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Code cannot be empty or whitespace only")
        return v

    @field_validator("source_language", "target_language")
    @classmethod
    def language_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return v.strip().lower()


class SaveTranslationPayload(BaseModel):
    mode: str = Field(..., min_length=1)
    source_language: str = Field(..., min_length=1)
    target_language: str = Field(..., min_length=1)
    input_text: str = Field(..., min_length=1)
    block_count: int
    model_used: str = Field(..., min_length=1)

    @field_validator("input_text")
    @classmethod
    def input_text_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Input cannot be empty or whitespace only")
        return v


class BlockItem(BaseModel):
    id: str
    code_snippet: str
    english_translation: str


class SyncEnglishToCodePayload(BaseModel):
    blocks: list[BlockItem]
    language: str
    custom_instructions: str | None = None
    workspace_id: str | None = None
    session_id: str | None = None
    repository_name: str | None = None
    file_path: str | None = None

    @field_validator("language")
    @classmethod
    def language_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return v.strip().lower()


class SimpleSyncPayload(BaseModel):
    original_code: str = Field(..., min_length=1, max_length=50000)
    updated_english: str = Field(..., min_length=1, max_length=20000)
    language: str = Field(..., min_length=1, max_length=30)
    tone: Literal["simple", "student", "example"] | None = None

    @field_validator("original_code")
    @classmethod
    def original_code_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Code cannot be empty or whitespace only")
        return v

    @field_validator("updated_english")
    @classmethod
    def updated_english_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Updated English cannot be empty or whitespace only")
        return v

    @field_validator("language")
    @classmethod
    def language_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Language cannot be empty or whitespace only")
        return v.strip().lower()


class CheckoutPayload(BaseModel):
    """BACK-06: access_token removed — auth via Authorization header (Depends)."""

    user_email: str = Field(..., min_length=5, max_length=254)


class SubscriptionCheckPayload(BaseModel):
    """No fields — subscription checks use GET with Authorization header only.
    Retained as an empty schema for any clients that POST a body.
    """


class WorkspaceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Workspace name cannot be empty")
        return v


class WorkspaceInvite(BaseModel):
    email: str = Field(..., min_length=3, max_length=100)
    role: str = Field("member", min_length=1, max_length=20)

    @field_validator("email")
    @classmethod
    def email_not_blank(cls, v: str) -> str:
        if not v.strip() or "@" not in v:
            raise ValueError("Valid email required")
        return v


class ApiKeyCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    workspace_id: str | None = None


class CreditCheckoutPayload(BaseModel):
    """BACK-06: access_token removed — auth via Authorization header (Depends)."""

    # No fields needed; auth is header-only


class VerifyPaymentPayload(BaseModel):
    razorpay_payment_id: str = Field(..., min_length=5)
    razorpay_order_id: str | None = None
    razorpay_subscription_id: str | None = None
    razorpay_signature: str = Field(..., min_length=5)
    # BACK-06: access_token removed — auth via Authorization header (Depends)
    payment_type: str = Field(..., pattern="^(subscription|credits)$")


class SharePayload(BaseModel):
    """Payload for publishing a history item with an optional public-link lifetime."""

    is_public: bool
    expires_in_days: Literal[1, 7, 30] | None = None


class PrivacyPreferencesPayload(BaseModel):
    cloud_processing: bool
    code_history: bool = False


class DesiredIndexStateCreate(BaseModel):
    import_id: str = Field(..., min_length=36, max_length=36)
    source_state_id: str = Field(..., min_length=36, max_length=36)
    index_configuration_id: str = Field(..., min_length=36, max_length=36)


class IndexRunCreate(BaseModel):
    desired_state_id: str = Field(..., min_length=36, max_length=36)
    status: str = Field(..., min_length=1, max_length=50)
    error_diagnostics: str | None = None
