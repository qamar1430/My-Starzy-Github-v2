"""
FastAPI Backend — REST API + Server-Sent Events for real-time progress.

Endpoints:
  POST /api/analyze              — Start analysis for a GitHub user
  GET  /api/sessions/{id}        — Get session status and results
  GET  /api/sessions/{id}/stream — SSE stream for real-time progress
  GET  /api/sessions/{id}/readme — Get generated README
  GET  /api/sessions/{id}/stats  — Detailed stats with ETA
  GET  /api/sessions/{id}/export — Export checkpoint as JSON
  POST /api/sessions/import      — Import a checkpoint
  GET  /api/sessions             — List all sessions
  GET  /api/providers            — Get AI provider status
  POST /api/config               — Update AI provider config
  GET  /api/health               — Health check
"""

from __future__ import annotations
import asyncio
import json
import logging
import os
import time
from typing import AsyncGenerator, Optional

from fastapi import FastAPI, HTTPException, BackgroundTasks, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# ✅ Fixed import path: ..pipeline → .pipeline (app.py is inside backend/api/)
from ..pipeline import StarzyPipeline
from ..core.progress_manager import ProgressManager
from ..providers.manager import AIProviderManager

logging.basicConfig(
    level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="My-Starzy-Github- API",
    description="AI-powered GitHub stars analyzer with 11 free AI providers",
    version="2.0.0",
)

# Configure allowed origins securely
allowed_origins_env = os.environ.get("ALLOWED_ORIGINS")
if allowed_origins_env:
    allowed_origins = [origin.strip() for origin in allowed_origins_env.split(",")]
else:
    # Sensible defaults for local development
    allowed_origins = [
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────────────────────────────────────
# Pipeline singleton
# ─────────────────────────────────────────────────────────────────────────────

_pipeline: Optional[StarzyPipeline] = None


def get_pipeline() -> StarzyPipeline:
    global _pipeline
    if _pipeline is None:
        _pipeline = StarzyPipeline.from_env()
    return _pipeline


# ─────────────────────────────────────────────────────────────────────────────
# Request/Response Models
# ─────────────────────────────────────────────────────────────────────────────


class AnalyzeRequest(BaseModel):
    username: str
    session_id: Optional[str] = None
    resume: bool = True
    github_token: Optional[str] = None


class ConfigRequest(BaseModel):
    cerebras_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None
    sambanova_api_key: Optional[str] = None
    openrouter_api_key: Optional[str] = None
    together_api_key: Optional[str] = None
    mistral_api_key: Optional[str] = None
    gemini_api_key: Optional[str] = None
    fireworks_api_key: Optional[str] = None
    cohere_api_key: Optional[str] = None
    huggingface_api_key: Optional[str] = None
    ollama_enabled: bool = False
    ollama_host: str = "http://localhost:11434"
    ollama_model: str = "llama3.2"
    max_concurrent: int = 5
    github_token: Optional[str] = None


class ImportCheckpointRequest(BaseModel):
    checkpoint_data: dict


# ─────────────────────────────────────────────────────────────────────────────
# Active sessions store (in-memory for SSE streaming)
# ─────────────────────────────────────────────────────────────────────────────

_active_sessions: dict[str, asyncio.Queue] = {}


# ─────────────────────────────────────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────────────────────────────────────


@app.get("/api/health")
async def health():
    """Health check."""
    pipeline = get_pipeline()
    provider_status = pipeline.ai.status()
    return {
        "status": "ok",
        "version": "2.0.0",
        "providers_available": provider_status["available_providers"],
        "providers_total": provider_status["total_providers"],
        "timestamp": time.time(),
    }


@app.post("/api/analyze")
async def analyze(req: AnalyzeRequest, background_tasks: BackgroundTasks):
    """Start analysis for a GitHub user. Returns session_id immediately."""
    pipeline = get_pipeline()

    # Override github token if provided
    if req.github_token:
        pipeline.github_agent.github_token = req.github_token

    # Create event queue for SSE
    queue: asyncio.Queue = asyncio.Queue()
    session_id = req.session_id

    async def run_pipeline():
        nonlocal session_id
        try:
            async for event in pipeline.run(
                username=req.username,
                session_id=session_id,
                resume=req.resume,
            ):
                # Capture session_id from first event
                if session_id is None and "session_id" in event.get("data", {}):
                    session_id = event["data"]["session_id"]
                    _active_sessions[session_id] = queue

                if session_id and session_id in _active_sessions:
                    await _active_sessions[session_id].put(event)

        except Exception as e:
            if session_id and session_id in _active_sessions:
                await _active_sessions[session_id].put(
                    {
                        "type": "error",
                        "message": str(e),
                        "data": {},
                        "timestamp": time.time(),
                    }
                )
        finally:
            if session_id and session_id in _active_sessions:
                await _active_sessions[session_id].put(None)  # Sentinel

    background_tasks.add_task(run_pipeline)

    # Return immediately with a placeholder session_id
    import uuid

    placeholder_id = req.session_id or str(uuid.uuid4())
    _active_sessions[placeholder_id] = queue

    return {"session_id": placeholder_id, "status": "started", "username": req.username}


@app.get("/api/sessions/{session_id}/stream")
async def stream_session(session_id: str):
    """SSE stream for real-time progress updates."""

    async def event_generator() -> AsyncGenerator[str, None]:
        queue = _active_sessions.get(session_id)
        if not queue:
            yield f"data: {json.dumps({'type': 'error', 'message': 'Session not found or already complete'})}\n\n"
            return

        while True:
            try:
                event = await asyncio.wait_for(queue.get(), timeout=30.0)
                if event is None:  # Sentinel = done
                    yield f"data: {json.dumps({'type': 'done'})}\n\n"
                    break
                yield f"data: {json.dumps(event)}\n\n"
            except asyncio.TimeoutError:
                yield f"data: {json.dumps({'type': 'ping', 'timestamp': time.time()})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@app.get("/api/sessions/{session_id}")
async def get_session(session_id: str):
    """Get session status and all results."""
    pipeline = get_pipeline()
    session = pipeline.pm.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    results = {}
    # Use get_completed_results() — returns {task_name: result} for all completed tasks
    all_results = pipeline.pm.get_completed_results(session_id)
    for task_name, result in all_results.items():
        results[task_name] = result

    return {**session.to_dict(), "results": results}


@app.get("/api/sessions/{session_id}/stats")
async def get_stats(session_id: str):
    """Get detailed statistics with ETA and per-agent breakdown."""
    pipeline = get_pipeline()
    stats = pipeline.pm.get_progress_summary(session_id)
    if not stats:
        raise HTTPException(status_code=404, detail="Session not found")
    return stats


@app.get("/api/sessions/{session_id}/readme", response_class=PlainTextResponse)
async def get_readme(session_id: str):
    """Get the generated README.md content."""
    pipeline = get_pipeline()
    readme_data = pipeline.pm.get_task_result(session_id, "generate_readme")
    if not readme_data:
        raise HTTPException(status_code=404, detail="README not generated yet")
    return readme_data.get("readme", "")


@app.get("/api/sessions/{session_id}/export")
async def export_checkpoint(session_id: str):
    """Export full session checkpoint as JSON (for backup/transfer)."""
    pipeline = get_pipeline()
    try:
        data = pipeline.pm.export_checkpoint(session_id)
        return data
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@app.post("/api/sessions/import")
async def import_checkpoint(req: ImportCheckpointRequest):
    """Import a previously exported checkpoint."""
    pipeline = get_pipeline()
    try:
        session_id = pipeline.pm.import_checkpoint(req.checkpoint_data)
        return {"status": "imported", "session_id": session_id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Import failed: {e}")


@app.get("/api/sessions")
async def list_sessions():
    """List all sessions (most recent first)."""
    pipeline = get_pipeline()
    return pipeline.pm.list_sessions(limit=50)


@app.get("/api/providers")
async def get_providers():
    """Get status of all AI providers."""
    pipeline = get_pipeline()
    return pipeline.ai.status()


@app.post("/api/config")
async def update_config(req: ConfigRequest):
    """Update AI provider configuration and rebuild pipeline."""
    global _pipeline

    config: dict = {"ai_providers": {}}

    key_map = {
        "cerebras_api_key": ("cerebras", "CEREBRAS_API_KEY"),
        "groq_api_key": ("groq", "GROQ_API_KEY"),
        "sambanova_api_key": ("sambanova", "SAMBANOVA_API_KEY"),
        "openrouter_api_key": ("openrouter", "OPENROUTER_API_KEY"),
        "together_api_key": ("together", "TOGETHER_API_KEY"),
        "mistral_api_key": ("mistral", "MISTRAL_API_KEY"),
        "gemini_api_key": ("gemini", "GEMINI_API_KEY"),
        "fireworks_api_key": ("fireworks", "FIREWORKS_API_KEY"),
        "cohere_api_key": ("cohere", "COHERE_API_KEY"),
        "huggingface_api_key": ("huggingface", "HUGGINGFACE_API_KEY"),
    }

    for field_name, (provider_name, env_var) in key_map.items():
        key = getattr(req, field_name, None)
        if key:
            os.environ[env_var] = key
            config["ai_providers"][provider_name] = {"api_key": key}

    if req.ollama_enabled:
        os.environ["OLLAMA_ENABLED"] = "true"
        config["ai_providers"]["ollama"] = {
            "host": req.ollama_host,
            "model": req.ollama_model,
        }

    if req.github_token:
        os.environ["GITHUB_TOKEN"] = req.github_token
        config["github_token"] = req.github_token

    # Rebuild pipeline with new config
    _pipeline = StarzyPipeline.create(config)

    return {
        "status": "updated",
        "providers": _pipeline.ai.status(),
        "adaptive_concurrency": _pipeline.ai.adaptive_concurrency,
    }


@app.delete("/api/sessions/cleanup")
async def cleanup_sessions(days: int = 7):
    """Delete sessions older than N days."""
    pipeline = get_pipeline()
    deleted = pipeline.pm.cleanup_sessions(max_age_days=days)
    return {"deleted": deleted, "older_than_days": days}
