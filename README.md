# ⭐ My-Starzy-Github-

> **AI-powered analysis of your GitHub starred repositories** — powered by 11 free AI providers and 8 specialized agents.

[![Python 3.11+](https://img.shields.io/badge/Python-3.11+-blue.svg)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.104+-green.svg)](https://fastapi.tiangolo.com)
[![React 18](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev)
[![Free AI](https://img.shields.io/badge/AI-100%25%20Free-yellow.svg)](#ai-providers)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey.svg)](LICENSE)

---

## 🚀 What It Does

My-Starzy-Github- analyzes all your GitHub starred repositories using a **multi-agent AI pipeline**:

| Agent | What It Does |
|-------|-------------|
| ⭐ **GitHub Stars** | Fetches all your starred repos via GitHub API |
| 📝 **Summarizer** | Generates AI summaries for each repo |
| 🗂 **Categorizer** | Clusters repos by topic, language, and purpose |
| 📈 **Trend Analyst** | Identifies technology trends in your stars |
| 💡 **Recommender** | Suggests repos you might like based on your stars |
| 🔒 **Security Audit** | Scans for security risks, abandoned repos, license issues |
| 📖 **Readability** | Scores documentation quality for each repo |
| 📄 **README Generator** | Creates a curated README of your starred repos |

---

## 🤖 AI Providers (All 100% Free)

The app uses **11 free AI providers** with automatic fallback — if one hits a rate limit, it switches to the next:

| # | Provider | Free Tier | Model |
|---|----------|-----------|-------|
| 1 | **Cerebras** ⚡ | Unlimited (18K tokens/sec) | Llama-3.3-70B |
| 2 | **Groq** 🚀 | 60 RPM, 300K TPM | Llama-3.3-70B |
| 3 | **SambaNova** 🧠 | Unlimited free | Llama-3.3-70B |
| 4 | **OpenRouter** 🌐 | 50+ free models | Llama-3.3-70B |
| 5 | **Together AI** 🤝 | Free `:free` models | Llama-3.3-70B |
| 6 | **Mistral AI** 🌊 | 1M tokens/month | mistral-small |
| 7 | **Google Gemini** ✨ | 1500 req/day | gemini-1.5-flash |
| 8 | **Fireworks AI** 🎆 | $1 credit/month | Llama-3.1-70B |
| 9 | **Cohere** 🔮 | 1000 calls/month | command-r-plus |
| 10 | **HuggingFace** 🤗 | 300 req/hr | Mistral-7B |
| 11 | **Ollama** 🦙 | Local, unlimited | llama3.2 |

> **Priority order:** Cerebras → Groq → SambaNova → OpenRouter → Together → Mistral → Gemini → Fireworks → Cohere → HuggingFace → Ollama

---

## 💾 Progress Saving & Resume

Every agent **saves its progress** before moving to the next task. If the analysis is interrupted:

- ✅ Completed agents are **not re-run**
- ✅ Partially completed agents **resume from last checkpoint**
- ✅ All results are saved to `data/sessions/<session_id>/`
- ✅ Resume via the UI or `POST /api/sessions/{id}/resume`

Progress is saved as atomic JSON checkpoints — no data loss even on crash.

---

## 🏗 Architecture

```
My-Starzy-Github-/
├── backend/
│   ├── agents/                    # 8 specialized AI agents
│   │   ├── github_stars_agent.py
│   │   ├── summarizer_agent.py
│   │   ├── categorizer_agent.py
│   │   ├── trend_analyst_agent.py
│   │   ├── recommender_agent.py
│   │   ├── security_audit_agent.py  ← NEW
│   │   ├── readability_agent.py
│   │   └── readme_generator_agent.py
│   ├── providers/                 # 11 free AI providers
│   │   ├── manager.py             # Unified interface + auto-fallback
│   │   ├── base.py
│   │   ├── cerebras_provider.py
│   │   ├── groq_provider.py
│   │   ├── sambanova_provider.py  ← NEW
│   │   ├── fireworks_provider.py  ← NEW
│   │   ├── cohere_provider.py     ← NEW
│   │   └── ...8 more providers
│   ├── core/
│   │   ├── orchestrator.py        # Multi-agent coordinator
│   │   └── progress_manager.py    # Checkpoint save/resume
│   ├── api/
│   │   └── app.py                 # FastAPI + SSE endpoints
│   └── pipeline.py                # Main 8-stage pipeline
├── frontend/
│   ├── index.html                 # React SPA (no build step needed)
│   └── src/
│       ├── components/            # ProgressBar, RepoCard, SecurityBadge, ProviderStatus
│       ├── pages/                 # Dashboard, AnalysisPage, ResultsPage
│       ├── store/                 # App state (useReducer)
│       └── utils/                 # API client, SSE helpers
├── .env.example                   # All 11 provider keys template
├── requirements.txt
└── Dockerfile
```

---

## ⚡ Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/My-Starzy-Github-
cd My-Starzy-Github-
pip install -r requirements.txt
```

### 2. Configure API Keys

```bash
cp .env.example .env
# Edit .env — add at least ONE AI provider key
# Recommended: Cerebras (unlimited free) or Groq (fastest)
```

### 3. Run

```bash
python -m backend.api.app
# Open: http://localhost:8080
```

### 4. Docker

```bash
docker build -t my-starzy-github .
docker run -p 8080:8080 --env-file .env my-starzy-github
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/sessions` | Start new analysis |
| `GET` | `/api/sessions/{id}` | Get session status |
| `GET` | `/api/sessions/{id}/stream` | SSE progress stream |
| `POST` | `/api/sessions/{id}/resume` | Resume interrupted session |
| `GET` | `/api/sessions/{id}/results` | Get full results |
| `GET` | `/api/sessions/{id}/export` | Export as JSON/Markdown |
| `GET` | `/api/providers/status` | AI provider health check |
| `PUT` | `/api/providers/keys` | Update provider API keys |

---

## 📊 Results

After analysis, you get:

- **Overview** — stats, top categories, language distribution
- **Repos Explorer** — searchable/filterable list with AI summaries
- **Security Audit** — risk scores, high-risk repos, recommendations
- **Trend Analysis** — technology trends in your stars
- **Recommendations** — repos you might like
- **Generated README** — curated markdown of your starred repos

---

## 🛡 Security

- GitHub tokens stored in `localStorage` only (never sent to third parties)
- AI provider keys stored in `.env` (never committed to git)
- All API calls use HTTPS
- No telemetry or analytics

---

## 🧪 Testing

```bash
# Install test dependencies
pip install pytest pytest-asyncio

# Run all tests
pytest

# Run with coverage
pytest --tb=short -v
```

**Test coverage:**
| Module | Tests | Status |
|--------|-------|--------|
| `providers/` — BaseProvider, AIMessage, AIResponse | 19 | ✅ |
| `providers/` — SambaNova, Fireworks, Cohere | 8 | ✅ |
| `providers/` — AIProviderManager | 5 | ✅ |
| `core/progress_manager` — Session lifecycle | 20 | ✅ |
| `agents/security_audit_agent` — Heuristics + AI | 20 | ✅ |
| **Total** | **59** | **✅ All pass** |

---

## 📄 License

MIT — see [LICENSE](LICENSE)

---

*Built with ❤️ using 11 free AI providers and 8 specialized agents.*
