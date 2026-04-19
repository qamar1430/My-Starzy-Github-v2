# ⭐ My-Starzy-Github-

> **AI-Powered GitHub Stars Analyzer** — Analyze, categorize, and get insights from your GitHub starred repositories using **11 free AI providers** with unlimited usage.

[![Python](https://img.shields.io/badge/Python-3.11+-blue?logo=python)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-green?logo=fastapi)](https://fastapi.tiangolo.com)
[![Free AI](https://img.shields.io/badge/AI-11%20Free%20Providers-yellow)](https://github.com)
[![License](https://img.shields.io/badge/License-MIT-purple)](LICENSE)

---

## 🚀 What It Does

My-Starzy-Github- uses **8 specialized AI agents** working in parallel to analyze your GitHub starred repositories:

| Agent | Purpose |
|-------|---------|
| ⭐ **GitHub Stars** | Fetches all starred repos with metadata |
| 📝 **Summarizer** | Generates AI summaries for each repo |
| 📂 **Categorizer** | Clusters repos by topic/language/purpose |
| 📈 **Trend Analyst** | Identifies technology trends in your stars |
| 💡 **Recommender** | Suggests similar repos you might like |
| 🔒 **Security Audit** | Scans for security risks and vulnerabilities |
| 📖 **Readability** | Scores documentation quality |
| 📄 **README Generator** | Auto-generates a curated README from your stars |

---

## 🤖 Free AI Providers (11 Total — No Credit Card!)

| Provider | Free Tier | Model | Sign Up |
|----------|-----------|-------|---------|
| 🚀 **Cerebras** | **Unlimited** (18K t/s) | Llama 3.3 70B | [cloud.cerebras.ai](https://cloud.cerebras.ai) |
| ⚡ **Groq** | 60 RPM, 300K TPM | Llama 3.3 70B | [console.groq.com](https://console.groq.com) |
| 🦙 **SambaNova** | **Unlimited** | Llama 3.3 70B | [cloud.sambanova.ai](https://cloud.sambanova.ai) |
| 🔀 **OpenRouter** | 50+ free models | Llama 3.3 70B | [openrouter.ai](https://openrouter.ai) |
| 🤝 **Together AI** | Free :free models | Llama 3.3 70B | [api.together.xyz](https://api.together.xyz) |
| 🌟 **Mistral AI** | 1M tokens/month | mistral-small | [console.mistral.ai](https://console.mistral.ai) |
| ✨ **Google Gemini** | 1500 req/day | gemini-1.5-flash | [aistudio.google.com](https://aistudio.google.com) |
| 🎆 **Fireworks AI** | 600 req/day | Llama 3.1 70B | [fireworks.ai](https://fireworks.ai) |
| 🧠 **Cohere** | 1000 req/month | command-r-plus | [dashboard.cohere.com](https://dashboard.cohere.com) |
| 🤗 **HuggingFace** | 300 req/hr | Mistral 7B | [huggingface.co](https://huggingface.co/settings/tokens) |
| 🦙 **Ollama** | **Truly Unlimited** (local) | Any model | [ollama.ai](https://ollama.ai) |

> **Tip:** Add Cerebras + Groq + SambaNova for the best experience — all unlimited/high-limit and free!

---

## ✨ Key Features

- **🔄 Auto-Resume**: Pipeline saves progress after every task. If interrupted, it resumes from the last checkpoint — no work lost.
- **⚡ Parallel Processing**: Multiple agents work simultaneously with adaptive concurrency.
- **🔀 Smart Fallback**: Automatically switches providers if one fails or hits rate limits.
- **📡 Real-Time Updates**: Server-Sent Events (SSE) stream live progress to the dashboard.
- **💾 SQLite Checkpoints**: WAL-mode SQLite for fast, concurrent checkpoint writes.
- **📤 Export**: Download results as JSON, CSV, or Markdown README.
- **🔒 Security Audit**: AI-powered security risk assessment for your starred repos.
- **📖 Readability Scoring**: Documentation quality grades (A-F) for each repo.

---

## 🛠️ Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/My-Starzy-Github-
cd My-Starzy-Github-
pip install -r requirements.txt
```

### 2. Configure API Keys

```bash
cp .env.example .env
# Edit .env and add at least one API key
```

**Minimum setup** (just one key needed):
```bash
# Option A: Groq (fastest, 60 RPM free)
GROQ_API_KEY=gsk_your_key_here

# Option B: Cerebras (unlimited, fastest)
CEREBRAS_API_KEY=csk_your_key_here

# Option C: SambaNova (unlimited free)
SAMBANOVA_API_KEY=your_key_here
```

### 3. Run

```bash
python run.py
```

Open **http://localhost:8080** in your browser.

---

## 📁 Project Structure

```
My-Starzy-Github-/
├── backend/
│   ├── agents/                 # 8 specialized AI agents
│   │   ├── github_stars_agent.py
│   │   ├── summarizer_agent.py
│   │   ├── categorizer_agent.py
│   │   ├── trend_analyst_agent.py
│   │   ├── recommender_agent.py
│   │   ├── security_audit_agent.py
│   │   ├── readability_agent.py
│   │   └── readme_generator_agent.py
│   ├── core/
│   │   ├── orchestrator.py     # Multi-agent task coordinator
│   │   └── progress_manager.py # SQLite checkpoint system
│   ├── providers/
│   │   ├── manager.py          # 11 AI providers with fallback
│   │   └── base.py             # Provider base classes
│   ├── api/
│   │   └── app.py              # FastAPI REST + SSE endpoints
│   └── pipeline.py             # Main analysis pipeline
├── frontend/
│   └── index.html              # React dashboard (CDN, no build needed)
├── data/
│   ├── checkpoints/            # SQLite progress database
│   ├── cache/                  # GitHub API response cache
│   └── exports/                # Exported results
├── run.py                      # Single-command startup
├── requirements.txt
├── .env.example
└── Dockerfile
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/analyze` | Start analysis for a GitHub user |
| `GET` | `/api/sessions/{id}` | Get session status and results |
| `GET` | `/api/sessions/{id}/stream` | SSE stream for real-time progress |
| `GET` | `/api/sessions/{id}/readme` | Get generated README |
| `GET` | `/api/sessions/{id}/stats` | Detailed stats with ETA |
| `GET` | `/api/sessions/{id}/export` | Export checkpoint as JSON |
| `POST` | `/api/sessions/import` | Import a checkpoint |
| `GET` | `/api/sessions` | List all sessions |
| `GET` | `/api/providers` | Get AI provider status |
| `POST` | `/api/config` | Update AI provider config |
| `GET` | `/api/health` | Health check |

---

## 🐳 Docker

```bash
# Build
docker build -t my-starzy-github .

# Run
docker run -p 8080:8080 \
  -e GROQ_API_KEY=gsk_your_key \
  -e CEREBRAS_API_KEY=csk_your_key \
  my-starzy-github
```

---

## 💾 Progress Saving & Resume

Every agent task saves its result to SQLite before moving on. If the pipeline is interrupted:

```python
# Resume from last checkpoint
POST /api/analyze
{
  "username": "torvalds",
  "resume": true  # ← auto-detects and resumes
}
```

The checkpoint system uses:
- **WAL mode** for concurrent writes
- **Atomic transactions** for data integrity
- **Per-task granularity** — each repo summary is saved individually
- **Export/Import** — transfer checkpoints between machines

---

## 📄 License

MIT License — free to use, modify, and distribute.

---

*Built with ❤️ using FastAPI, React, and 11 free AI providers*
