#!/usr/bin/env python3
"""
Single-command startup script for My-Starzy-Github-.
Serves both the FastAPI backend and the frontend on port 8080.

Usage:
    python run.py                    # Start on port 8080
    python run.py --port 3000        # Custom port
    python run.py --dev              # Development mode with auto-reload
    python run.py --check            # Check provider availability only
"""
from __future__ import annotations
import argparse
import os
import sys
from pathlib import Path

# Ensure we're running from the project root
PROJECT_ROOT = Path(__file__).parent
os.chdir(PROJECT_ROOT)
sys.path.insert(0, str(PROJECT_ROOT))


def check_providers() -> None:
    """Check which AI providers are configured."""
    from dotenv import load_dotenv
    load_dotenv()

    providers = {
        "Cerebras  (unlimited 🚀)": os.getenv("CEREBRAS_API_KEY", ""),
        "Groq      (60 RPM ⚡)":    os.getenv("GROQ_API_KEY", ""),
        "SambaNova (unlimited 🦙)": os.getenv("SAMBANOVA_API_KEY", ""),
        "OpenRouter (50+ models)":  os.getenv("OPENROUTER_API_KEY", ""),
        "Together  (free models)":  os.getenv("TOGETHER_API_KEY", ""),
        "Mistral   (1M/month)":     os.getenv("MISTRAL_API_KEY", ""),
        "Gemini    (1500/day)":     os.getenv("GEMINI_API_KEY", ""),
        "Fireworks (600/day)":      os.getenv("FIREWORKS_API_KEY", ""),
        "Cohere    (1000/month)":   os.getenv("COHERE_API_KEY", ""),
        "HuggingFace (300/hr)":     os.getenv("HUGGINGFACE_API_KEY", ""),
        "Ollama    (local ∞)":      os.getenv("OLLAMA_ENABLED", "false"),
    }

    print("\n🤖 AI Provider Status:")
    print("─" * 45)
    configured = 0
    for name, key in providers.items():
        if name.startswith("Ollama"):
            ok = key.lower() == "true"
        else:
            ok = bool(key and len(key) > 5)
        status = "✅ Configured" if ok else "⬜ Not set"
        print(f"  {name:<30} {status}")
        if ok:
            configured += 1

    print("─" * 45)
    print(f"  Total configured: {configured}/11 providers")

    if configured == 0:
        print("\n⚠️  No providers configured!")
        print("   Copy .env.example to .env and add at least one API key.")
        print("   Recommended: Groq (fastest) or Cerebras (unlimited)")
        print("   Get free keys at: https://console.groq.com")
    else:
        print(f"\n✅ Ready! {configured} provider(s) available.")
    print()


def main() -> None:
    parser = argparse.ArgumentParser(description="My-Starzy-Github- — AI-powered GitHub stars analyzer")
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", "8080")), help="Port to listen on (default: 8080)")
    parser.add_argument("--host", default="0.0.0.0", help="Host to bind to (default: 0.0.0.0)")
    parser.add_argument("--dev", action="store_true", help="Enable development mode with auto-reload")
    parser.add_argument("--check", action="store_true", help="Check provider availability and exit")
    args = parser.parse_args()

    # Load environment
    from dotenv import load_dotenv
    load_dotenv()

    # Check providers
    check_providers()

    if args.check:
        return

    # Ensure data directories exist
    for d in ["data/checkpoints", "data/cache", "data/exports"]:
        Path(d).mkdir(parents=True, exist_ok=True)

    print(f"🚀 Starting My-Starzy-Github- on http://{args.host}:{args.port}")
    print(f"   Dashboard: http://localhost:{args.port}")
    print(f"   API docs:  http://localhost:{args.port}/docs")
    print(f"   Mode: {'Development (auto-reload)' if args.dev else 'Production'}")
    print()

    import uvicorn
    uvicorn.run(
        "backend.api.app:app",
        host=args.host,
        port=args.port,
        reload=args.dev,
        log_level="debug" if args.dev else "info",
        access_log=args.dev,
    )


if __name__ == "__main__":
    main()
