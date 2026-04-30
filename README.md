# ⭐ StarKB — GitHub Stars Knowledge Base

> Transform your GitHub stars into a structured, AI-powered knowledge base with **16 free AI providers**, **9 parallel AI agents**, and **full progress persistence**.

---

## 🚀 What is StarKB?

StarKB analyzes your GitHub starred repositories using AI and generates:
- **Deep structured analysis** of every repo (domain, security, health, commercial, AI role, etc.)
- **Project roadmaps** with copy-paste AI prompts tailored to your starred tools
- **Exportable knowledge base** in Markdown format, optionally synced to Google Drive

---

## 🤖 Multi-Agent Architecture

StarKB uses **9 specialized AI agents** running in **parallel** via `Promise.allSettled`:

| Agent | Responsibility |
|-------|---------------|
| 🏗️ ArchitectAgent | Domain, type, language, topics |
| 🔒 SecurityAgent | Risk level, indicators, Dockerfile/script analysis |
| 💚 HealthAgent | Sustainability, maintenance score, bus factor |
| 💰 CommercialAgent | License, pricing model, open-source status |
| 📝 SummarizerAgent | Short snippet, LLM semantic tags |
| 🔍 ProblemAgent | Problems addressed, solutions, real-world evidence |
| 🕳️ GapsAgent | Known limitations, missing cases, open questions |
| 🧠 AIRoleAgent | Role in AI systems, LLM tools, integration patterns |
| 💡 SmartIdeaAgent | Core insight, reasoning pattern, transferable patterns |

Each agent saves its result to **IndexedDB immediately** after completion — so if the browser crashes mid-analysis, progress is never lost.

---

## 🆓 Free & Unlimited AI Providers (16 total)

### Tier 1 — Fastest & Unlimited

| Provider | Model | Limit | Get Key |
|----------|-------|-------|---------|
| **Cerebras** ⚡ | Llama 3.3 70B | **UNLIMITED FREE** (18k tokens/sec!) | [cloud.cerebras.ai](https://cloud.cerebras.ai) |
| **Groq** | Llama 3.3 70B | 14,400 req/day FREE | [console.groq.com](https://console.groq.com/keys) |
| **SambaNova** | Meta Llama 3.3 70B | **UNLIMITED FREE** | [cloud.sambanova.ai](https://cloud.sambanova.ai) |
| **Mistral** | Mistral Small | 1M tokens/month FREE | [console.mistral.ai](https://console.mistral.ai/api-keys) |
| **Gemini** | Gemini 2.0 Flash | 1M tokens/min FREE | [aistudio.google.com](https://aistudio.google.com/app/apikey) |

### Tier 2 — Good Free Tiers

| Provider | Model | Limit | Get Key |
|----------|-------|-------|---------|
| **OpenRouter** | Llama 3.3 70B :free | Free models, no CC | [openrouter.ai](https://openrouter.ai/keys) |
| **GitHub Models** | GPT-4o-mini, Llama | Free via GitHub token | [github.com/settings/tokens](https://github.com/settings/tokens) |
| **DeepInfra** | Llama 3.3 70B | Free tier | [deepinfra.com](https://deepinfra.com/dash/api_keys) |
| **Novita AI** | Llama 3.1 70B | Free tier | [novita.ai](https://novita.ai/settings#key-management) |
| **Lepton AI** | Llama 3 70B | Free tier | [dashboard.lepton.ai](https://dashboard.lepton.ai/credentials) |
| **Chutes AI** | DeepSeek R1, Llama | Free tier | [chutes.ai](https://chutes.ai/app/api-token) |

### Tier 3 — Small Monthly Credit

| Provider | Model | Limit | Get Key |
|----------|-------|-------|---------|
| **Fireworks AI** | Llama 3.1 70B | $1/month FREE | [fireworks.ai](https://fireworks.ai/account/api-keys) |
| **Together AI** | Llama 3 70B | $1/month FREE | [api.together.xyz](https://api.together.xyz) |
| **Cohere** | Command R+ | 1000 calls/month | [dashboard.cohere.com](https://dashboard.cohere.com/api-keys) |
| **HuggingFace** | Llama 3 8B | Free serverless | [huggingface.co](https://huggingface.co/settings/tokens) |

### Tier 4 — Local / Offline

| Provider | Model | Limit | Install |
|----------|-------|-------|---------|
| **Ollama** | Any local model | **UNLIMITED, offline** | [ollama.ai](https://ollama.ai) |

---

## 💾 Progress Persistence System

StarKB saves progress at **every stage** so you can always resume:

| Stage | What's Saved | Where |
|-------|-------------|-------|
| Wizard step | Current step (0-5) | `localStorage.wizardStep` |
| API keys | All provider keys | `localStorage.aiKeys` |
| GitHub token | Auth token | `localStorage.githubToken` |
| Repo fetch | All repos + metadata | IndexedDB (`StarDatabase`) |
| Per-agent result | Each agent's output immediately | IndexedDB per repo |
| Orchestrator stage | filtering → filtered → building → done | `localStorage.orchestrator_progress` |
| Roadmap output | Full generated roadmap | `localStorage.orchestrator_progress` |

**Resume Banner**: If you close the browser mid-analysis, a banner appears on next load offering to resume from where you left off.

---

## 🏗️ Architecture

```
StarKBWizard (React)
├── Step 0: Welcome
├── Step 1: GitHub Token + Google Drive Auth
├── Step 2: AI Provider Keys (16 providers)
├── Step 3: Intent (Backup / Build)
├── Step 4: Analysis Pipeline
│   ├── fetchStarredRepos() → IndexedDB
│   ├── fetchRepoDeepContext() → IndexedDB (resume-aware)
│   └── runBatchAnalysis() → 9 agents × N repos (parallel)
│       ├── ArchitectAgent
│       ├── SecurityAgent
│       ├── HealthAgent
│       ├── CommercialAgent
│       ├── SummarizerAgent
│       ├── ProblemAgent
│       ├── GapsAgent
│       ├── AIRoleAgent
│       └── SmartIdeaAgent
└── Step 5: Results (Roadmap / KB Export)

lib/
├── ai.ts          — 16 provider unified layer + smart rotation
├── agents.ts      — 9 parallel AI agents + batch orchestration
├── orchestrator.ts — Roadmap generation + progress persistence
├── github.ts      — GitHub API + deep context fetching
├── db.ts          — Dexie IndexedDB schema
├── export.ts      — Markdown KB generation
└── gdrive.ts      — Google Drive sync
```

---

## 🚀 Quick Start

```bash
# 1. Clone
git clone https://github.com/YOUR_USERNAME/My-Starzy-Github-
cd My-Starzy-Github-

# 2. Install
npm install

# 3. Configure
cp .env.example .env.local
# Add at least ONE provider key (Cerebras or Groq recommended — both free)

# 4. Run
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and follow the wizard.

---

## 📋 Requirements

- Node.js 18+
- At least one free AI provider key (see table above)
- GitHub Personal Access Token (for fetching starred repos)

---

## 🔒 Privacy

- All data is stored **locally** in your browser's IndexedDB
- API keys are stored in `localStorage` (never sent to any server except the AI provider)
- Google Drive sync is optional and uses OAuth

---

## 📄 License

MIT
