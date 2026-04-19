"""
HuggingFace Inference Provider — Free serverless inference.
Free: ~300 req/hour, thousands of models available.
Best models: mistralai/Mistral-7B-Instruct-v0.3, meta-llama/Llama-3.2-3B-Instruct
Signup: https://huggingface.co/settings/tokens
"""
from __future__ import annotations
import time
import logging
import aiohttp
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

HF_FREE_MODELS = [
    "mistralai/Mistral-7B-Instruct-v0.3",
    "meta-llama/Llama-3.2-3B-Instruct",
    "microsoft/Phi-3-mini-4k-instruct",
    "google/gemma-2-2b-it",
    "Qwen/Qwen2.5-7B-Instruct",
]


class HuggingFaceProvider(BaseProvider):
    """
    HuggingFace Serverless Inference — Free tier.
    Free: ~300 req/hour, 5K tokens/min.
    Get token: https://huggingface.co/settings/tokens
    """

    name = "huggingface"
    is_free = True

    def __init__(self, api_key: str = "", model: str = "mistralai/Mistral-7B-Instruct-v0.3"):
        super().__init__(api_key, model or "mistralai/Mistral-7B-Instruct-v0.3")

    @property
    def base_url(self) -> str:
        return f"https://api-inference.huggingface.co/models/{self.model}/v1/chat/completions"

    def is_available(self) -> bool:
        return bool(self.api_key and self.api_key.startswith("hf_"))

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
            "stream": False,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        async with aiohttp.ClientSession() as session:
            async with session.post(
                self.base_url, json=payload, headers=headers, timeout=aiohttp.ClientTimeout(total=120)
            ) as resp:
                data = await resp.json()
                if resp.status != 200:
                    raise RuntimeError(f"HuggingFace error {resp.status}: {data}")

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
        logger.debug(f"HuggingFace [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
