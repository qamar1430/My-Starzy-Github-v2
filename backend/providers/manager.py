"""
AI Provider Manager — Unified interface for ALL free AI providers.

Supported providers (all 100% free, no credit card needed):
  1.  Cerebras     — 18,000 tokens/sec, truly unlimited, fastest on earth
  2.  Groq         — 60 RPM, 300K TPM, Llama 3.3 70B quality
  3.  OpenRouter   — 50+ free models, no credit card
  4.  Together AI  — Free :free models (Llama 3.3 70B, DeepSeek)
  5.  Mistral AI   — 1M tokens/month free, mistral-small-latest
  6.  Google Gemini— 1500 req/day free tier (gemini-1.5-flash)
  7.  HuggingFace  — 300 req/hr free inference API
  8.  Cohere       — 1000 req/month free (command-r-plus)
  9.  SambaNova    — Unlimited free tier (Meta Llama 3.3 70B)
  10. Fireworks AI — 600 req/day free (Llama 3.1 405B)
  11. Ollama       — Local, truly unlimited, no API key needed

Priority order: Cerebras → Groq → SambaNova → OpenRouter → Together → Mistral → Gemini → Fireworks → Cohere → HuggingFace → Ollama
Falls back automatically if a provider fails or hits rate limits.
"""
from __future__ import annotations
import asyncio
import logging
import os
import time
from dataclasses import dataclass, field
from typing import Optional

import httpx

# Re-export base types so agents can import from here
from .base import AIMessage, AIResponse, BaseProvider

logger = logging.getLogger(__name__)


@dataclass
class ProviderStats:
    name: str
    available: bool
    requests_made: int = 0
    requests_failed: int = 0
    total_tokens: int = 0
    avg_latency_ms: float = 0.0
    last_error: str = ""


# ─────────────────────────────────────────────────────────────────────────────
# Provider Implementations
# ─────────────────────────────────────────────────────────────────────────────

class CerebrasProvider(BaseProvider):
    """Cerebras — 18,000 tokens/sec, truly unlimited free tier."""
    name = "cerebras"
    model = "llama-3.3-70b"
    BASE_URL = "https://api.cerebras.ai/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("csk-"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class GroqProvider(BaseProvider):
    """Groq — Fastest free AI. 60 RPM, 300K TPM, Llama 3.3 70B."""
    name = "groq"
    model = "llama-3.3-70b-versatile"
    BASE_URL = "https://api.groq.com/openai/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("gsk_"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class SambaNovaProvider(BaseProvider):
    """SambaNova — Unlimited free tier, Meta Llama 3.3 70B Instruct."""
    name = "sambanova"
    model = "Meta-Llama-3.3-70B-Instruct"
    BASE_URL = "https://api.sambanova.ai/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 10)

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class OpenRouterProvider(BaseProvider):
    """OpenRouter — 50+ free models, no credit card required."""
    name = "openrouter"
    model = "meta-llama/llama-3.3-70b-instruct:free"
    BASE_URL = "https://openrouter.ai/api/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("sk-or-"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                    "HTTP-Referer": "https://github.com/My-Starzy-Github-",
                    "X-Title": "My-Starzy-Github-",
                },
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class TogetherProvider(BaseProvider):
    """Together AI — Free :free models including Llama 3.3 70B and DeepSeek."""
    name = "together"
    model = "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free"
    BASE_URL = "https://api.together.xyz/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 10)

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class MistralProvider(BaseProvider):
    """Mistral AI — 1M tokens/month free, mistral-small-latest."""
    name = "mistral"
    model = "mistral-small-latest"
    BASE_URL = "https://api.mistral.ai/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 10)

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class GeminiProvider(BaseProvider):
    """Google Gemini — 1500 req/day free (gemini-1.5-flash)."""
    name = "gemini"
    model = "gemini-1.5-flash"
    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("AIza"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        # Convert messages to Gemini format
        contents = []
        system_text = ""
        for m in messages:
            if m.role == "system":
                system_text = m.content
            else:
                contents.append({"role": "user" if m.role == "user" else "model", "parts": [{"text": m.content}]})

        payload: dict = {
            "contents": contents,
            "generationConfig": {"maxOutputTokens": max_tokens, "temperature": temperature},
        }
        if system_text:
            payload["systemInstruction"] = {"parts": [{"text": system_text}]}

        url = self.BASE_URL.format(model=self.model)
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(f"{url}?key={self.api_key}", json=payload, headers={"Content-Type": "application/json"})
            resp.raise_for_status()
            data = resp.json()

        latency = (time.monotonic() - t0) * 1000
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        tokens = data.get("usageMetadata", {}).get("totalTokenCount", 0)
        r = AIResponse(content=text, provider=self.name, model=self.model, tokens_used=tokens, latency_ms=latency)
        self._track(r)
        return r


class FireworksProvider(BaseProvider):
    """Fireworks AI — 600 req/day free, Llama 3.1 405B quality."""
    name = "fireworks"
    model = "accounts/fireworks/models/llama-v3p1-70b-instruct"
    BASE_URL = "https://api.fireworks.ai/inference/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("fw_"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class CohereProvider(BaseProvider):
    """Cohere — 1000 req/month free, command-r-plus."""
    name = "cohere"
    model = "command-r-plus"
    BASE_URL = "https://api.cohere.ai/v1/chat"

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 10)

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        # Convert to Cohere format
        chat_history = []
        message = ""
        preamble = ""
        for m in messages:
            if m.role == "system":
                preamble = m.content
            elif m.role == "user":
                message = m.content
            elif m.role == "assistant":
                chat_history.append({"role": "CHATBOT", "message": m.content})

        payload: dict = {
            "model": self.model,
            "message": message,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if preamble:
            payload["preamble"] = preamble
        if chat_history:
            payload["chat_history"] = chat_history

        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(
                self.BASE_URL,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()

        latency = (time.monotonic() - t0) * 1000
        text = data.get("text", "")
        tokens = data.get("meta", {}).get("tokens", {}).get("output_tokens", 0)
        r = AIResponse(content=text, provider=self.name, model=self.model, tokens_used=tokens, latency_ms=latency)
        self._track(r)
        return r


class HuggingFaceProvider(BaseProvider):
    """HuggingFace — 300 req/hr free inference API."""
    name = "huggingface"
    model = "mistralai/Mistral-7B-Instruct-v0.3"
    BASE_URL = "https://api-inference.huggingface.co/models/{model}/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("hf_"))

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        url = self.BASE_URL.format(model=self.model)
        async with httpx.AsyncClient(timeout=90) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {self.api_key}", "Content-Type": "application/json"},
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "max_tokens": max_tokens, "temperature": temperature},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["choices"][0]["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("usage", {}).get("total_tokens", 0), latency_ms=latency)
        self._track(r)
        return r


class OllamaProvider(BaseProvider):
    """Ollama — Local, truly unlimited, no API key needed."""
    name = "ollama"
    model = "llama3.2"

    def __init__(self, api_key: str = "", model: str = "llama3.2", host: str = "http://localhost:11434"):
        super().__init__(api_key=api_key, model=model or "llama3.2")
        self.host = host
        self.BASE_URL = f"{host}/api/chat"

    def is_available(self) -> bool:
        return os.getenv("OLLAMA_ENABLED", "false").lower() == "true"

    async def complete(self, messages: list[AIMessage], max_tokens: int = 1024, temperature: float = 0.3) -> AIResponse:
        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(
                self.BASE_URL,
                json={"model": self.model, "messages": [{"role": m.role, "content": m.content} for m in messages], "stream": False, "options": {"num_predict": max_tokens, "temperature": temperature}},
            )
            resp.raise_for_status()
            data = resp.json()
        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(content=data["message"]["content"], provider=self.name, model=self.model, tokens_used=data.get("eval_count", 0), latency_ms=latency)
        self._track(r)
        return r


# ─────────────────────────────────────────────────────────────────────────────
# Token Bucket Rate Limiter
# ─────────────────────────────────────────────────────────────────────────────

class TokenBucketRateLimiter:
    """Token bucket rate limiter — prevents 429 errors."""

    def __init__(self, rate_per_minute: int):
        self.rate = rate_per_minute / 60.0  # tokens per second
        self.capacity = max(rate_per_minute, 1)
        self.tokens = float(self.capacity)
        self.last_refill = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self) -> None:
        async with self._lock:
            now = time.monotonic()
            elapsed = now - self.last_refill
            self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
            self.last_refill = now

            if self.tokens < 1:
                wait_time = (1 - self.tokens) / self.rate
                await asyncio.sleep(wait_time)
                self.tokens = 0
            else:
                self.tokens -= 1


# ─────────────────────────────────────────────────────────────────────────────
# AI Provider Manager
# ─────────────────────────────────────────────────────────────────────────────

class AIProviderManager:
    """
    Manages all 11 free AI providers with automatic fallback, rate limiting,
    and adaptive concurrency.
    """

    # Rate limits in requests per minute
    RATE_LIMITS = {
        "cerebras":   1000,  # Truly unlimited — high cap
        "groq":         60,
        "sambanova":   200,  # Generous free tier
        "openrouter":   20,
        "together":     60,
        "mistral":      60,
        "gemini":       15,  # 1500/day ≈ 1/min sustained
        "fireworks":    10,  # 600/day ≈ 0.4/min sustained
        "cohere":        2,  # 1000/month ≈ 1.4/day
        "huggingface":   5,
        "ollama":     9999,  # Local — unlimited
    }

    def __init__(self, providers: list[BaseProvider]):
        self.providers = providers
        self._stats: dict[str, ProviderStats] = {
            p.name: ProviderStats(name=p.name, available=p.is_available())
            for p in providers
        }
        self._rate_limiters: dict[str, TokenBucketRateLimiter] = {
            p.name: TokenBucketRateLimiter(self.RATE_LIMITS.get(p.name, 10))
            for p in providers
        }

    @classmethod
    def from_env(cls) -> "AIProviderManager":
        """Create manager from environment variables."""
        providers: list[BaseProvider] = [
            CerebrasProvider(api_key=os.getenv("CEREBRAS_API_KEY", "")),
            GroqProvider(api_key=os.getenv("GROQ_API_KEY", "")),
            SambaNovaProvider(api_key=os.getenv("SAMBANOVA_API_KEY", "")),
            OpenRouterProvider(api_key=os.getenv("OPENROUTER_API_KEY", "")),
            TogetherProvider(api_key=os.getenv("TOGETHER_API_KEY", "")),
            MistralProvider(api_key=os.getenv("MISTRAL_API_KEY", "")),
            GeminiProvider(api_key=os.getenv("GEMINI_API_KEY", "")),
            FireworksProvider(api_key=os.getenv("FIREWORKS_API_KEY", "")),
            CohereProvider(api_key=os.getenv("COHERE_API_KEY", "")),
            HuggingFaceProvider(api_key=os.getenv("HUGGINGFACE_API_KEY", "")),
            OllamaProvider(
                model=os.getenv("OLLAMA_MODEL", "llama3.2"),
                host=os.getenv("OLLAMA_HOST", "http://localhost:11434"),
            ),
        ]
        return cls(providers)

    @classmethod
    def create(cls, config: dict) -> "AIProviderManager":
        """Create manager from config dict."""
        ai_cfg = config.get("ai_providers", {})
        providers: list[BaseProvider] = [
            CerebrasProvider(api_key=ai_cfg.get("cerebras", {}).get("api_key", os.getenv("CEREBRAS_API_KEY", ""))),
            GroqProvider(api_key=ai_cfg.get("groq", {}).get("api_key", os.getenv("GROQ_API_KEY", ""))),
            SambaNovaProvider(api_key=ai_cfg.get("sambanova", {}).get("api_key", os.getenv("SAMBANOVA_API_KEY", ""))),
            OpenRouterProvider(api_key=ai_cfg.get("openrouter", {}).get("api_key", os.getenv("OPENROUTER_API_KEY", ""))),
            TogetherProvider(api_key=ai_cfg.get("together", {}).get("api_key", os.getenv("TOGETHER_API_KEY", ""))),
            MistralProvider(api_key=ai_cfg.get("mistral", {}).get("api_key", os.getenv("MISTRAL_API_KEY", ""))),
            GeminiProvider(api_key=ai_cfg.get("gemini", {}).get("api_key", os.getenv("GEMINI_API_KEY", ""))),
            FireworksProvider(api_key=ai_cfg.get("fireworks", {}).get("api_key", os.getenv("FIREWORKS_API_KEY", ""))),
            CohereProvider(api_key=ai_cfg.get("cohere", {}).get("api_key", os.getenv("COHERE_API_KEY", ""))),
            HuggingFaceProvider(api_key=ai_cfg.get("huggingface", {}).get("api_key", os.getenv("HUGGINGFACE_API_KEY", ""))),
            OllamaProvider(
                model=ai_cfg.get("ollama", {}).get("model", os.getenv("OLLAMA_MODEL", "llama3.2")),
                host=ai_cfg.get("ollama", {}).get("host", os.getenv("OLLAMA_HOST", "http://localhost:11434")),
            ),
        ]
        return cls(providers)

    async def complete(
        self,
        messages: list[AIMessage],
        max_tokens: int = 1024,
        temperature: float = 0.3,
        preferred_provider: Optional[str] = None,
    ) -> AIResponse:
        """
        Complete with automatic fallback and retry.
        Tries providers in priority order, retrying with exponential backoff.
        """
        available = [p for p in self.providers if p.is_available()]
        if not available:
            raise RuntimeError("No AI providers available. Please configure at least one API key.")

        # Reorder if preferred provider specified
        if preferred_provider:
            available = sorted(available, key=lambda p: 0 if p.name == preferred_provider else 1)

        last_error: Optional[Exception] = None

        for provider in available:
            for attempt in range(3):  # 3 retries per provider
                try:
                    # Apply rate limiting
                    await self._rate_limiters[provider.name].acquire()

                    response = await provider.complete(messages, max_tokens=max_tokens, temperature=temperature)

                    # Update stats
                    stats = self._stats[provider.name]
                    stats.requests_made += 1
                    stats.total_tokens += response.tokens_used
                    n = stats.requests_made
                    stats.avg_latency_ms = ((stats.avg_latency_ms * (n - 1)) + response.latency_ms) / n
                    stats.available = True

                    logger.debug(f"✅ {provider.name} [{provider.model}] {response.tokens_used}t {response.latency_ms:.0f}ms")
                    return response

                except httpx.HTTPStatusError as e:
                    if e.response.status_code == 429:
                        wait = 2 ** attempt
                        logger.warning(f"⚠️  {provider.name} rate limited, waiting {wait}s (attempt {attempt+1}/3)")
                        await asyncio.sleep(wait)
                        last_error = e
                        continue
                    elif e.response.status_code in (401, 403):
                        logger.error(f"❌ {provider.name} auth error: {e.response.status_code}")
                        self._stats[provider.name].available = False
                        self._stats[provider.name].last_error = f"Auth error {e.response.status_code}"
                        break
                    else:
                        wait = 2 ** attempt
                        logger.warning(f"⚠️  {provider.name} HTTP {e.response.status_code}, retry in {wait}s")
                        await asyncio.sleep(wait)
                        last_error = e

                except Exception as e:
                    wait = 2 ** attempt
                    logger.warning(f"⚠️  {provider.name} error: {e}, retry in {wait}s (attempt {attempt+1}/3)")
                    await asyncio.sleep(wait)
                    last_error = e
                    self._stats[provider.name].requests_failed += 1
                    self._stats[provider.name].last_error = str(e)[:200]

        raise RuntimeError(f"All AI providers failed. Last error: {last_error}")

    def status(self) -> dict:
        """Get status of all providers."""
        return {
            "providers": [
                {
                    "name": p.name,
                    "model": p.model,
                    "available": p.is_available(),
                    "requests_made": self._stats[p.name].requests_made,
                    "requests_failed": self._stats[p.name].requests_failed,
                    "total_tokens": self._stats[p.name].total_tokens,
                    "avg_latency_ms": round(self._stats[p.name].avg_latency_ms, 1),
                    "last_error": self._stats[p.name].last_error,
                    "rate_limit_rpm": self.RATE_LIMITS.get(p.name, 10),
                }
                for p in self.providers
            ],
            "total_providers": len(self.providers),
            "available_providers": sum(1 for p in self.providers if p.is_available()),
        }

    @property
    def adaptive_concurrency(self) -> int:
        """
        Auto-tune concurrency based on available providers and their rate limits.
        More providers = more parallel workers.
        """
        available = [p for p in self.providers if p.is_available()]
        if not available:
            return 1
        total_rpm = sum(self.RATE_LIMITS.get(p.name, 10) for p in available)
        # 1 worker per 10 RPM, capped at 25
        return min(25, max(1, total_rpm // 10))
