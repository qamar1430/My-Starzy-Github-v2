"""
Google Gemini Provider — Free tier available.
Free: 250 req/day (gemini-1.5-flash), 60 RPM.
Best free model: gemini-1.5-flash (fast, capable)
Signup: https://aistudio.google.com/app/apikey
"""
from __future__ import annotations
import time
import logging
import aiohttp
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

GEMINI_FREE_MODELS = [
    "gemini-1.5-flash",       # 250 req/day free, fast
    "gemini-1.5-flash-8b",    # Smaller, faster
    "gemini-2.0-flash-lite",  # Newest lite model
]


class GeminiProvider(BaseProvider):
    """
    Google Gemini — Free tier with daily limits.
    Free: 250 req/day for gemini-1.5-flash, 60 RPM.
    Get key: https://aistudio.google.com/app/apikey
    """

    name = "gemini"
    is_free = True
    base_url = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"

    def __init__(self, api_key: str = "", model: str = "gemini-1.5-flash"):
        super().__init__(api_key, model or "gemini-1.5-flash")

    def is_available(self) -> bool:
        return bool(self.api_key and len(self.api_key) > 10)

    async def complete(
        self,
        messages: list[AIMessage],
        max_tokens: int = 1024,
        temperature: float = 0.7,
        **kwargs,
    ) -> AIResponse:
        t0 = time.monotonic()
        url = self.base_url.format(model=self.model) + f"?key={self.api_key}"

        # Convert messages to Gemini format
        contents = []
        system_text = ""
        for msg in messages:
            if msg.role == "system":
                system_text = msg.content
            elif msg.role == "user":
                contents.append({"role": "user", "parts": [{"text": msg.content}]})
            elif msg.role == "assistant":
                contents.append({"role": "model", "parts": [{"text": msg.content}]})

        payload: dict = {
            "contents": contents,
            "generationConfig": {
                "maxOutputTokens": max_tokens,
                "temperature": temperature,
            },
        }
        if system_text:
            payload["systemInstruction"] = {"parts": [{"text": system_text}]}

        async with aiohttp.ClientSession() as session:
            async with session.post(
                url, json=payload, timeout=aiohttp.ClientTimeout(total=60)
            ) as resp:
                data = await resp.json()
                if resp.status != 200:
                    raise RuntimeError(f"Gemini error {resp.status}: {data}")

        latency = (time.monotonic() - t0) * 1000
        content = data["candidates"][0]["content"]["parts"][0]["text"]
        tokens = data.get("usageMetadata", {}).get("totalTokenCount", 0)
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
        logger.debug(f"Gemini [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
