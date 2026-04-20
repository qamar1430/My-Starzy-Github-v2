"""
SambaNova Cloud Provider — Free tier: unlimited, Meta-Llama-3.3-70B-Instruct
API: https://cloud.sambanova.ai
"""
from __future__ import annotations
import logging
import os
import time
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

SAMBANOVA_API_URL = "https://api.sambanova.ai/v1/chat/completions"
DEFAULT_MODEL = "Meta-Llama-3.3-70B-Instruct"


class SambanovaProvider(BaseProvider):
    name = "sambanova"

    def __init__(self, api_key: str = "", model: str = ""):
        super().__init__(
            api_key=api_key or os.getenv("SAMBANOVA_API_KEY", ""),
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
            raise RuntimeError("SambaNova API key not configured")

        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                SAMBANOVA_API_URL,
                json={
                    "model": self.model,
                    "messages": [{"role": m.role, "content": m.content} for m in messages],
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                    "stream": False,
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
