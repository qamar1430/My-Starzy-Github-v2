"""
OpenRouter Provider — Free models, no credit card needed.
Free models (2026): google/gemma-3-27b-it:free, meta-llama/llama-3.3-70b-instruct:free,
  nvidia/llama-3.1-nemotron-ultra-253b-v1:free, mistralai/mistral-7b-instruct:free,
  deepseek/deepseek-r1:free, qwen/qwen3-235b-a22b:free
Signup: https://openrouter.ai
"""
from __future__ import annotations
import time
import logging
import aiohttp
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

# Best free models on OpenRouter (April 2026)
OPENROUTER_FREE_MODELS = [
    "meta-llama/llama-3.3-70b-instruct:free",       # GPT-4 level, 128K ctx
    "google/gemma-3-27b-it:free",                    # Google Gemma 3, 128K ctx
    "nvidia/llama-3.1-nemotron-ultra-253b-v1:free",  # NVIDIA, 262K ctx
    "deepseek/deepseek-r1:free",                     # Reasoning model
    "qwen/qwen3-235b-a22b:free",                     # Qwen 3, 235B params
    "mistralai/mistral-7b-instruct:free",            # Fast & reliable
    "openrouter/auto",                               # Auto-select best free
]


class OpenRouterProvider(BaseProvider):
    """
    OpenRouter — Unified API for 29+ free models.
    Free: No credit card, rate-limited but generous.
    Get key: https://openrouter.ai/keys
    """

    name = "openrouter"
    is_free = True
    base_url = "https://openrouter.ai/api/v1/chat/completions"

    def __init__(self, api_key: str = "", model: str = "meta-llama/llama-3.3-70b-instruct:free"):
        super().__init__(api_key, model or "meta-llama/llama-3.3-70b-instruct:free")

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("sk-or-"))

    async def complete(
        self,
        messages: list[AIMessage],
        max_tokens: int = 1024,
        temperature: float = 0.7,
        **kwargs,
    ) -> AIResponse:
        t0 = time.monotonic()
        payload = {
            "model": self.model,
            "messages": [{"role": m.role, "content": m.content} for m in messages],
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/My-Starzy-Github-",
            "X-Title": "My-Starzy-Github-",
        }
        async with aiohttp.ClientSession() as session:
            async with session.post(
                self.base_url, json=payload, headers=headers, timeout=aiohttp.ClientTimeout(total=90)
            ) as resp:
                data = await resp.json()
                if resp.status != 200:
                    raise RuntimeError(f"OpenRouter error {resp.status}: {data}")

        latency = (time.monotonic() - t0) * 1000
        content = data["choices"][0]["message"]["content"]
        tokens = data.get("usage", {}).get("total_tokens", 0)
        response = AIResponse(
            content=content,
            model=self.model,
            provider=self.name,
            tokens_used=tokens,
            latency_ms=latency,
            cost_usd=0.0,
            raw=data,
        )
        self._track(response)
        logger.debug(f"OpenRouter [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
