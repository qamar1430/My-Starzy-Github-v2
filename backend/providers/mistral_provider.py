"""
Mistral AI Provider — Free tier with 1M tokens/month.
Free: mistral-small-latest, 1M tokens/month, no credit card.
Signup: https://console.mistral.ai
"""
from __future__ import annotations
import time
import logging
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

MISTRAL_FREE_MODELS = [
    "mistral-small-latest",   # Free tier, 1M tokens/month
    "open-mistral-7b",        # Fully open, free
    "open-mixtral-8x7b",      # MoE model, free
    "open-mixtral-8x22b",     # Largest open model
]


class MistralProvider(BaseProvider):
    """
    Mistral AI — European AI with strong multilingual support.
    Free tier: 1M tokens/month with mistral-small-latest.
    Get key: https://console.mistral.ai/api-keys
    """

    name = "mistral"
    is_free = True
    base_url = "https://api.mistral.ai/v1/chat/completions"

    def __init__(self, api_key: str = "", model: str = "mistral-small-latest"):
        super().__init__(api_key, model or "mistral-small-latest")

    def is_available(self) -> bool:
        return bool(self.api_key)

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
        logger.debug(f"Mistral [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
