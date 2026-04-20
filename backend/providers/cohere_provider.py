"""
Cohere Provider — Free tier: 1,000 API calls/month (Trial key, no credit card)
Model: command-r-plus (free), command-r, command-light
API: https://cohere.com
"""
from __future__ import annotations
import logging
import os
import time
import httpx
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

COHERE_API_URL = "https://api.cohere.com/v2/chat"
DEFAULT_MODEL = "command-r-plus"


class CohereProvider(BaseProvider):
    name = "cohere"

    def __init__(self, api_key: str = "", model: str = ""):
        super().__init__(
            api_key=api_key or os.getenv("COHERE_API_KEY", ""),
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
            raise RuntimeError("Cohere API key not configured")

        t0 = time.monotonic()
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                COHERE_API_URL,
                json={
                    "model": self.model,
                    "messages": [{"role": m.role, "content": m.content} for m in messages],
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                },
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
            )
            resp.raise_for_status()
            data = resp.json()

        latency = (time.monotonic() - t0) * 1000
        # Cohere v2 response format
        content = data["message"]["content"][0]["text"]
        billed = data.get("usage", {}).get("billed_units", {})
        tokens = billed.get("input_tokens", 0) + billed.get("output_tokens", 0)
        r = AIResponse(
            content=content,
            provider=self.name,
            model=self.model,
            tokens_used=tokens,
            latency_ms=latency,
        )
        self._track(r)
        return r
