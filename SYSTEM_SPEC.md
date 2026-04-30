# SYSTEM_SPEC: StarKB & Architect AI Platform
*Last Updated: 2026-04-18*

## 1. Core Principles & UX
- **No Flattery/Smart-Aleck**: Provide direct, professional software engineering.
- **Top-Notch UX**: Dark theme, modern UI (Tailwind, Framer Motion, Shadcn).
- **Multi-language**: Must have UI toggle for Arabic (RTL) / English (LTR). Default Arabic capability.
- **White-labeling**: Keep infrastructure invisible. Use custom domains for auth conceptually.
- **Non-Coder Friendly (ADHD-friendly)**: Output detailed, micro-task roadmaps with specific copy-paste prompts and explicit reasoning.

## 2. Intent Forks
- **Intent A (Backup & Extract)**: Generate `GITHUB_STARS_KB.md` locally and push to Google Drive.
- **Intent B (Build Project)**: Semantic search on raw stars -> feed best 30 to Orchestrator -> Generate `ROADMAP_SPECIFICATIONS.md` + `GITHUB_STARS_KB.md`.

## 3. Architecture & Load Balancing (The API Router)
- **Keys Supported**: Gemini (Orchestrator required), Groq, OpenRouter, HuggingFace, Ollama (Local), etc.
- **Router Logic (Round Robin Fallback)**: 
  - Try Provider A -> If Rate Limit or 3 strikes -> Switch to Provider B.
  - If all exhausted -> delay -> reset -> back to Provider A.
  - Logs every switch/failure into local/firebase telemetry.

## 4. Deep Fetching Engine
- **Files to retrieve via Octokit/Github API**: `README.md`, `Dockerfile`, `package.json`, `install.sh`, CI workflows.
- **Security Check**: Look for `curl | bash`, exposed tokens, sketchy telemetry.

## 5. Persistence & Resilience
- **Database**: IndexedDB for local chunks (resumable fetches using `owner+name+sha`).
- **Cloud Sync**: Google Drive to store output markdown files silently via OAuth token.
- **Telemetry**: Firebase Firestore collection (`activity_logs`) to record user actions and errors.
- **Dashboard**: Logged in users see a Dashboard of previous work rather than restarting the welcome wizard.
