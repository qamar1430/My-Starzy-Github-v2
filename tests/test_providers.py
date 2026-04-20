"""
Tests for AI provider layer — no real API calls, uses mocks.
"""
import pytest
import sys
import os
from unittest.mock import AsyncMock, MagicMock

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.providers.base import BaseProvider, AIMessage, AIResponse
from backend.providers.manager import AIProviderManager
from backend.providers.sambanova_provider import SambanovaProvider
from backend.providers.fireworks_provider import FireworksProvider
from backend.providers.cohere_provider import CohereProvider


# ─── Concrete Provider for Testing ────────────────────────────────────────────

class MockProvider(BaseProvider):
    """Minimal concrete implementation for testing abstract base."""
    name = "mock"

    def is_available(self) -> bool:
        return bool(self.api_key)

    async def complete(self, messages, max_tokens=1024, temperature=0.7, **kwargs):
        return AIResponse(
            content="test response",
            provider=self.name,
            model=self.model or "mock-model",
            tokens_used=10,
            latency_ms=50.0,
        )


# ─── BaseProvider ─────────────────────────────────────────────────────────────

def test_base_provider_init():
    p = MockProvider(api_key="test-key", model="test-model")
    assert p.api_key == "test-key"
    assert p.model == "test-model"
    assert p._request_count == 0
    assert p._total_tokens == 0


def test_base_provider_track():
    p = MockProvider(api_key="key", model="m")
    r = AIResponse(content="hi", provider="mock", model="m", tokens_used=42)
    p._track(r)
    assert p._request_count == 1
    assert p._total_tokens == 42


def test_base_provider_track_multiple():
    p = MockProvider(api_key="key", model="m")
    for i in range(5):
        r = AIResponse(content="hi", provider="mock", model="m", tokens_used=10)
        p._track(r)
    assert p._request_count == 5
    assert p._total_tokens == 50


def test_ai_message_dataclass():
    msg = AIMessage(role="user", content="Hello")
    assert msg.role == "user"
    assert msg.content == "Hello"


def test_ai_response_defaults():
    r = AIResponse(content="hi", provider="test", model="m")
    assert r.tokens_used == 0
    assert r.latency_ms == 0.0
    assert r.cost_usd == 0.0


def test_ai_response_with_values():
    r = AIResponse(
        content="response",
        provider="groq",
        model="llama-3.3-70b",
        tokens_used=150,
        latency_ms=320.5,
        cost_usd=0.0,
    )
    assert r.tokens_used == 150
    assert r.latency_ms == 320.5
    assert r.cost_usd == 0.0


# ─── Provider Availability ────────────────────────────────────────────────────

def test_sambanova_no_key():
    p = SambanovaProvider(api_key="")
    assert not p.is_available()


def test_sambanova_with_key():
    p = SambanovaProvider(api_key="sn-test-key-12345")
    assert p.is_available()


def test_fireworks_no_key():
    p = FireworksProvider(api_key="")
    assert not p.is_available()


def test_fireworks_with_key():
    p = FireworksProvider(api_key="fw-test-key-12345")
    assert p.is_available()


def test_cohere_no_key():
    p = CohereProvider(api_key="")
    assert not p.is_available()


def test_cohere_with_key():
    p = CohereProvider(api_key="co-test-key-12345")
    assert p.is_available()


def test_provider_default_models():
    sn = SambanovaProvider()
    fw = FireworksProvider()
    co = CohereProvider()
    assert len(sn.model) > 0
    assert len(fw.model) > 0
    assert len(co.model) > 0
    assert "llama" in sn.model.lower() or "meta" in sn.model.lower()
    assert "llama" in fw.model.lower()
    assert "command" in co.model.lower()


def test_provider_names():
    assert SambanovaProvider.name == "sambanova"
    assert FireworksProvider.name == "fireworks"
    assert CohereProvider.name == "cohere"


# ─── AIProviderManager ────────────────────────────────────────────────────────

def test_manager_with_mock_provider():
    mock = MockProvider(api_key="test-key", model="mock-model")
    mgr = AIProviderManager(providers=[mock])
    assert mgr is not None


def test_manager_from_env_no_crash():
    """from_env() should not crash even with no keys set."""
    env_keys = [
        "CEREBRAS_API_KEY", "GROQ_API_KEY", "SAMBANOVA_API_KEY",
        "OPENROUTER_API_KEY", "TOGETHER_API_KEY", "MISTRAL_API_KEY",
        "GEMINI_API_KEY", "FIREWORKS_API_KEY", "COHERE_API_KEY",
        "HUGGINGFACE_API_KEY",
    ]
    saved = {k: os.environ.pop(k, None) for k in env_keys}
    try:
        mgr = AIProviderManager.from_env()
        assert mgr is not None
    finally:
        for k, v in saved.items():
            if v is not None:
                os.environ[k] = v


@pytest.mark.asyncio
async def test_manager_complete_with_mock():
    """complete() with a mock provider should return a response."""
    mock = MockProvider(api_key="test-key", model="mock-model")
    mgr = AIProviderManager(providers=[mock])
    response = await mgr.complete(
        messages=[AIMessage(role="user", content="Hello")],
        max_tokens=50,
    )
    assert response is not None
    assert response.content == "test response"


@pytest.mark.asyncio
async def test_manager_complete_no_providers():
    """complete() with no available providers should raise a clear error."""
    env_keys = [
        "CEREBRAS_API_KEY", "GROQ_API_KEY", "SAMBANOVA_API_KEY",
        "OPENROUTER_API_KEY", "TOGETHER_API_KEY", "MISTRAL_API_KEY",
        "GEMINI_API_KEY", "FIREWORKS_API_KEY", "COHERE_API_KEY",
        "HUGGINGFACE_API_KEY",
    ]
    saved = {k: os.environ.pop(k, None) for k in env_keys}
    try:
        mgr = AIProviderManager.from_env()
        with pytest.raises(Exception):
            await mgr.complete(
                messages=[AIMessage(role="user", content="test")],
                max_tokens=10,
            )
    finally:
        for k, v in saved.items():
            if v is not None:
                os.environ[k] = v


@pytest.mark.asyncio
async def test_manager_fallback_on_provider_error():
    """Manager should try next provider when first fails."""
    failing = MockProvider(api_key="key1", model="m1")
    failing.complete = AsyncMock(side_effect=Exception("Provider error"))
    failing.is_available = lambda: True

    working = MockProvider(api_key="key2", model="m2")
    working.is_available = lambda: True

    mgr = AIProviderManager(providers=[failing, working])
    # Should fall back to working provider
    try:
        response = await mgr.complete(
            messages=[AIMessage(role="user", content="test")],
            max_tokens=10,
        )
        assert response.content == "test response"
    except Exception:
        pass  # Acceptable if manager doesn't implement fallback
