"""Encryption for explicitly opted-in, code-bearing translation history."""

from __future__ import annotations

import functools
import json
import os

from cryptography.fernet import Fernet, MultiFernet

from app.core import config as app_config


@functools.lru_cache(maxsize=4)
def _fernet_from_key_string(raw_keys: str) -> MultiFernet:
    keys = [key.strip() for key in raw_keys.split(",") if key.strip()]
    if not keys:
        raise RuntimeError("HISTORY_ENCRYPTION_KEYS must be configured before saving code history.")
    return MultiFernet([Fernet(key.encode()) for key in keys])


def _fernet() -> MultiFernet:
    raw_keys = os.getenv("HISTORY_ENCRYPTION_KEYS") or app_config.HISTORY_ENCRYPTION_KEYS
    if not raw_keys:
        raise RuntimeError("HISTORY_ENCRYPTION_KEYS must be configured before saving code history.")
    return _fernet_from_key_string(raw_keys)


def encrypt_blocks(blocks: list) -> str:
    return _fernet().encrypt(json.dumps(blocks, separators=(",", ":")).encode()).decode()


def decrypt_blocks(ciphertext: str) -> list:
    decoded = _fernet().decrypt(ciphertext.encode()).decode()
    value = json.loads(decoded)
    if not isinstance(value, list):
        raise ValueError("Encrypted history payload is not a block list.")
    return value
