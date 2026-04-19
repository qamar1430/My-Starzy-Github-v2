"""
Groq Provider — Free tier: 60 RPM, 300K TPM, no credit card needed.
Models: llama-3.3-70b-versatile, llama-3.1-8b-instant, mixtral-8x7b-32768, gemma2-9b-it
Signup: https://console.groq.com
"""
from __future__ import annotations
import time
import logging
import aiohttp
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

GROQ_FREE_MODELS = [
    "llama-3.3-70b-versatile",   # Best quality, 128K ctx
    "llama-3.1-8b-instant",       # Fastest, 128K ctx
    "mixtral-8x7b-32768",         # Good balance, 32K ctx
    "gemma2-9b-it",               # Google Gemma, 8K ctx
    "llama-3.1-70b-versatile",    # High quality fallback
]


class GroqProvider(BaseProvider):
    """
    Groq Cloud — Permanently free tier with rate limits.
    Free: 60 RPM, ~300K TPM, no credit card required.
    Get key: https://console.groq.com/keys
    """

    name = "groq"
    is_free = True
    base_url = "https://api.groq.com/openai/v1/chat/completions"

    def __init__(self, api_key: str = "", model: str = "llama-3.3-70b-versatile"):
        super().__init__(api_key, model or "llama-3.3-70b-versatile")

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("gsk_"))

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
        async with aiohttp.ClientSession() as session:
            async with session.post(
                self.base_url, json=payload, headers=headers, timeout=aiohttp.ClientTimeout(total=60)
            ) as resp:
                data = await resp.json()
                if resp.status != 200:
                    raise RuntimeError(f"Groq error {resp.status}: {data}")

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
        logger.debug(f"Groq [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
