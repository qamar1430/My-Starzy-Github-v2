"""Agent Orchestrator — Base classes and task coordination."""
from __future__ import annotations
import asyncio
import logging
from dataclasses import dataclass, field
from typing import Any, Optional

from ..core.progress_manager import ProgressManager
from ..providers.manager import AIProviderManager

logger = logging.getLogger(__name__)


@dataclass
class AgentTask:
    task_id: str
    agent_name: str
    payload: dict[str, Any]
    priority: int = 0
    retry_count: int = 0
    max_retries: int = 3


@dataclass
class AgentResult:
    task_id: str
    agent_name: str
    success: bool
    data: Any = None
    error: Optional[str] = None
    duration_ms: float = 0.0


class BaseAgent:
    """Base class for all agents."""
    name: str = "base"
    description: str = ""

    def __init__(self, ai_manager: AIProviderManager, progress_manager: ProgressManager, *args, **kwargs):
        self.ai = ai_manager
        self.pm = progress_manager

    async def run(self, task: AgentTask) -> AgentResult:
        raise NotImplementedError


class Orchestrator:
    """Coordinates multiple agents."""

    def __init__(self, agents: list[BaseAgent]):
        self.agents = {a.name: a for a in agents}

    async def submit(self, task: AgentTask) -> AgentResult:
        agent = self.agents.get(task.agent_name)
        if not agent:
            return AgentResult(task_id=task.task_id, agent_name=task.agent_name, success=False, error=f"Unknown agent: {task.agent_name}")
        return await agent.run(task)
