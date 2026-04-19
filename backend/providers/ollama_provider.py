"""
Ollama Provider — 100% local, truly unlimited, zero cost.
Requires Ollama running locally: https://ollama.ai
Models: llama3.2, mistral, gemma2, phi3, qwen2.5, deepseek-r1
"""
from __future__ import annotations
import time
import logging
import aiohttp
from .base import BaseProvider, AIMessage, AIResponse

logger = logging.getLogger(__name__)

OLLAMA_RECOMMENDED_MODELS = [
    "llama3.2",        # Meta Llama 3.2 3B — fast, good quality
    "llama3.1:8b",     # Meta Llama 3.1 8B — better quality
    "mistral",         # Mistral 7B — excellent instruction following
    "gemma2:9b",       # Google Gemma 2 9B
    "phi3:mini",       # Microsoft Phi-3 Mini — very fast
    "qwen2.5:7b",      # Alibaba Qwen 2.5 7B
    "deepseek-r1:8b",  # DeepSeek R1 reasoning
]


class OllamaProvider(BaseProvider):
    """
    Ollama — Local LLM inference, truly unlimited and free.
    Requires: curl -fsSL https://ollama.ai/install.sh | sh
    Then: ollama pull llama3.2
    """

    name = "ollama"
    is_free = True

    def __init__(self, api_key: str = "", model: str = "llama3.2", host: str = "http://localhost:11434"):
        super().__init__(api_key, model or "llama3.2")
        self.host = host

    @property
    def base_url(self) -> str:
        return f"{self.host}/api/chat"

    def is_available(self) -> bool:
        # Ollama doesn't need an API key — just needs to be running
        return True  # Will fail gracefully if not running

    async def check_running(self) -> bool:
        """Check if Ollama server is running."""
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{self.host}/api/tags", timeout=aiohttp.ClientTimeout(total=3)) as resp:
                    return resp.status == 200
        except Exception:
            return False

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
            "stream": False,
            "options": {
                "num_predict": max_tokens,
                "temperature": temperature,
            },
        }
        async with aiohttp.ClientSession() as session:
            async with session.post(
                self.base_url, json=payload, timeout=aiohttp.ClientTimeout(total=300)
            ) as resp:
                data = await resp.json()
                if resp.status != 200:
                    raise RuntimeError(f"Ollama error {resp.status}: {data}")

        latency = (time.monotonic() - t0) * 1000
        content = data["message"]["content"]
        tokens = data.get("eval_count", 0) + data.get("prompt_eval_count", 0)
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
        logger.debug(f"Ollama [{self.model}] {tokens} tokens in {latency:.0f}ms")
        return response
