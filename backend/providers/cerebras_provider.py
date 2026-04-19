"""
Cerebras Provider — World's fastest AI inference: 18,000+ tokens/sec.
Free tier: unlimited requests, no credit card needed.
Models: llama-3.3-70b, llama-3.1-8b (fastest)
Signup: https://cloud.cerebras.ai
"""
from __future__ import annotations
import time
import logging
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

CEREBRAS_FREE_MODELS = [
    "llama-3.3-70b",    # Best quality, 18K tokens/sec
    "llama-3.1-8b",     # Ultra-fast, 2100 tokens/sec
]


class CerebrasProvider(BaseProvider):
    """
    Cerebras Cloud — Wafer-Scale Engine, fastest AI on earth.
    Free tier: truly unlimited, no rate limits on free plan.
    Get key: https://cloud.cerebras.ai/platform/api-keys
    """

    name = "cerebras"
    is_free = True
    base_url = "https://api.cerebras.ai/v1/chat/completions"

    def __init__(self, api_key: str = "", model: str = "llama-3.3-70b"):
        super().__init__(api_key, model or "llama-3.3-70b")

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("csk-"))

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
        }
        async with httpx.AsyncClient(timeout=60) as client:
            resp = await client.post(self.base_url, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()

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
        logger.debug(f"Cerebras [{self.model}] {tokens} tokens in {latency:.0f}ms (🚀 fastest)")
        return response
