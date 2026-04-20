"""
Fireworks AI Provider — Free tier: $1 credit/month, fast inference
Supports: Llama-3.1-8B, Mixtral-8x7B, Qwen-2.5-72B, Phi-3-mini
API: https://fireworks.ai
"""
from __future__ import annotations
import logging
import os
import time
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

FIREWORKS_API_URL = "https://api.fireworks.ai/inference/v1/chat/completions"
DEFAULT_MODEL = "accounts/fireworks/models/llama-v3p1-8b-instruct"


class FireworksProvider(BaseProvider):
    name = "fireworks"

    def __init__(self, api_key: str = "", model: str = ""):
        super().__init__(
            api_key=api_key or os.getenv("FIREWORKS_API_KEY", ""),
            model=model or DEFAULT_MODEL,
        )

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 5)

    async def complete(
        self,
        messages: list[AIMessage],
        max_tokens: int = 1024,
        temperature: float = 0.3,
        **kwargs,
    ) -> AIResponse:
        if not self.is_available():
            raise RuntimeError("Fireworks API key not configured")

        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                FIREWORKS_API_URL,
                json={
                    "model": self.model,
                    "messages": [{"role": m.role, "content": m.content} for m in messages],
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                },
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
            )
            resp.raise_for_status()
            data = resp.json()

        latency = (time.monotonic() - t0) * 1000
        r = AIResponse(
            content=data["choices"][0]["message"]["content"],
            provider=self.name,
            model=self.model,
            tokens_used=data.get("usage", {}).get("total_tokens", 0),
            latency_ms=latency,
        )
        self._track(r)
        return r
