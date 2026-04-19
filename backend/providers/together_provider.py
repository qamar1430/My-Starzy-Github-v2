"""
Together AI Provider — Free tier with top open-source models.
Free: $1 credit on signup (enough for ~1M tokens), then pay-as-you-go.
Free models: meta-llama/Llama-3.3-70B-Instruct-Turbo-Free (truly free forever)
Signup: https://api.together.xyz
"""
from __future__ import annotations
import time
import logging
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

TOGETHER_FREE_MODELS = [
    "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free",   # Truly free, no credit needed
    "meta-llama/Llama-3.2-90B-Vision-Instruct-Turbo",  # Vision capable
    "deepseek-ai/DeepSeek-R1-Distill-Llama-70B-free",  # DeepSeek reasoning, free
    "Qwen/Qwen2.5-72B-Instruct-Turbo",                 # Qwen 72B
]


class TogetherProvider(BaseProvider):
    """
    Together AI — Fast inference for open-source models.
    Free models available with :free suffix — no credit card needed.
    Get key: https://api.together.xyz/settings/api-keys
    """

    name = "together"
    is_free = True
    base_url = "https://api.together.xyz/v1/chat/completions"

    def __init__(self, api_key: str = "", model: str = "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free"):
        super().__init__(api_key, model or "meta-llama/Llama-3.3-70B-Instruct-Turbo-Free")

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
        async with httpx.AsyncClient(timeout=90) as client:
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
        logger.debug(f"Together [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
