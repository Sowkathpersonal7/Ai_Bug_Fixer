# AI Bug Fixer Tool 🔧

An AI-powered tool that automatically analyzes Jira bugs and suggests code fixes for C/C++ embedded projects with shell scripts.

## Architecture

```
Ai_Bug_Fixer_Tool/
├── frontend/          # React + TypeScript + Vite + Tailwind
│   ├── src/
│   │   ├── components/   # Reusable UI components
│   │   ├── pages/        # Route pages
│   │   ├── services/     # API client
│   │   ├── hooks/        # Custom React hooks
│   │   └── types/        # TypeScript interfaces
│   └── ...
├── backend/           # Python FastAPI
│   ├── app/
│   │   ├── routes/       # API endpoints
│   │   ├── services/     # Business logic
│   │   ├── models/       # Pydantic + SQLAlchemy models
│   │   └── utils/        # Helper utilities
│   └── ...
└── README.md
```

## How It Works

1. **Enter Bug ID** — Provide a Jira issue key (e.g., `PROJ-1234`)
2. **Point to Source** — Local path, Gerrit, or GitHub repo
3. **AI Analyzes** — Fetches bug details, scans code, identifies root cause
4. **Get Fixes** — Receive 2-3 ranked fix suggestions with code diffs
5. **Review & Merge** — Developer reviews the suggested fix and applies it

## Quick Start

### Prerequisites

- Python 3.11+
- Node.js 18+
- Git (for Gerrit/GitHub clone support)

### Backend Setup

```bash
cd backend
python -m venv venv
source venv/bin/activate        # macOS/Linux
# or: venv\Scripts\activate     # Windows

pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your Jira/AI credentials

# Run server
python run.py
```

Backend runs at: `http://localhost:8000`
API docs at: `http://localhost:8000/docs`

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: `http://localhost:5173`

## Configuration

### Required Access from Your Organization

| Access | Purpose | How to Get |
|--------|---------|------------|
| **Jira API Token** | Fetch bug details | Atlassian Account → Security → API Tokens |
| **Jira Project Access** | Read bugs in your project | Ask your Jira admin for read access |
| **OpenAI API Key** (or Ollama) | AI analysis engine | openai.com/api or run Ollama locally |
| **Gerrit HTTP Password** | Clone from Gerrit | Gerrit Settings → HTTP Credentials |
| **GitHub PAT** (future) | Clone from GitHub | GitHub Settings → Developer settings → PAT |
| **Source Code Read Access** | Access to your C/C++ repo | Your team's repo permissions |

### Environment Variables (.env)

```env
# Jira
JIRA_URL=https://your-company.atlassian.net
JIRA_EMAIL=your-email@company.com
JIRA_API_TOKEN=your-api-token

# AI (choose one)
AI_PROVIDER=openai          # or "ollama" for local
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o

# Ollama (alternative - free, runs locally)
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=codellama

# Source Code
DEFAULT_SOURCE_MODE=local

# Gerrit (optional)
GERRIT_URL=https://gerrit.your-company.com
GERRIT_USERNAME=your-username
GERRIT_PASSWORD=your-http-password

# GitHub (optional, for future)
GITHUB_TOKEN=ghp_...
GITHUB_ORG=your-org
```

## Features

- **Jira Integration** — Automatically fetches bug title, description, steps to repro, error logs
- **Smart Parsing** — Extracts error signatures, timestamps, and patterns from logs
- **Multi-Source** — Local files, Gerrit clone, or GitHub clone
- **AI Root Cause Analysis** — Identifies the exact file and lines causing the bug
- **2-3 Fix Suggestions** — Ranked by confidence with risk assessment
- **Side-by-side Code Diff** — Original vs. Fixed code with copy button
- **History** — All past analyses saved with full details
- **Dark Mode UI** — Clean, professional dark theme
- **Settings Panel** — Configure everything from the UI

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |
| POST | `/api/bugs/fetch` | Fetch bug from Jira |
| POST | `/api/analysis/run` | Run full analysis |
| GET | `/api/history/` | List analysis history |
| GET | `/api/history/{id}` | Get analysis detail |
| DELETE | `/api/history/{id}` | Delete analysis |
| GET | `/api/settings/` | Get settings |
| PUT | `/api/settings/` | Update settings |
| POST | `/api/settings/test-jira` | Test Jira connection |
| POST | `/api/settings/test-ai` | Test AI connection |
| POST | `/api/source/validate` | Validate local source path |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Backend | Python FastAPI, Pydantic, SQLAlchemy |
| Database | SQLite (local, zero-config) |
| AI | OpenAI GPT-4o / Ollama (local) |
| Bug Tracker | Jira REST API |
| Source | Local filesystem, Git (Gerrit/GitHub) |
