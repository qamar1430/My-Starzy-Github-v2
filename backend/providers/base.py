"""
Base classes for AI providers.
All providers implement this interface for unified access.
"""
from __future__ import annotations
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Optional
import time
import logging

logger = logging.getLogger(__name__)


@dataclass
class AIMessage:
    role: str  # "system" | "user" | "assistant"
    content: str


@dataclass
class AIResponse:
    content: str
    model: str
    provider: str
    tokens_used: int = 0
    latency_ms: float = 0.0
    cost_usd: float = 0.0  # Always 0 for free providers
    raw: dict = field(default_factory=dict)


class BaseProvider(ABC):
    """Abstract base for all AI providers."""

    name: str = "base"
    is_free: bool = True
    supports_streaming: bool = False

    def __init__(self, api_key: str = "", model: str = ""):
        self.api_key = api_key
        self.model = model
        self._request_count = 0
        self._total_tokens = 0

    @abstractmethod
    async def complete(
        self,
        messages: list[AIMessage],
        max_tokens: int = 1024,
        temperature: float = 0.7,
        **kwargs: Any,
    ) -> AIResponse:
        """Send messages and get a completion response."""
        ...

    @abstractmethod
    def is_available(self) -> bool:
        """Check if this provider is currently available (has API key, etc.)."""
        ...

    def _track(self, response: AIResponse) -> None:
        self._request_count += 1
        self._total_tokens += response.tokens_used

    @property
    def stats(self) -> dict:
        return {
            "provider": self.name,
            "requests": self._request_count,
            "tokens": self._total_tokens,
        }
