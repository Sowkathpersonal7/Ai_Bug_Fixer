# AI Bug Fixer Tool — Project Notes

## What This Tool Does

An AI-powered bug analysis tool that:
1. Fetches bug details from a Jira ticket (Jira Data Center)
2. Scans a local C/C++ / shell script source code directory
3. Uses a local AI model (Ollama) to identify the root cause and suggest 2–3 ranked code fixes with diffs
4. Saves all analysis history to a local SQLite database
5. Provides a dark-themed web UI to view results, download reports, and re-analyze

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + TypeScript + Vite 5.4 + Tailwind CSS 3.4 |
| Backend | FastAPI 0.115.0 + Uvicorn (Python 3.13) |
| Database | SQLite via SQLAlchemy 2.0 async + aiosqlite |
| AI | Ollama (local) — model: `deepseek-coder-v2:16b` |
| Jira | `jira` Python library 3.8.0 — self-hosted Data Center |
| Machine | macOS arm64, Python at `/opt/homebrew/Cellar/python@3.13/` |

---

## Project Structure

```
Ai_Bug_Fixer_Tool/
├── start.sh                          # One-click startup script
├── PROJECT_NOTES.md                  # This file
├── backend/
│   ├── .env                          # Secrets (gitignored)
│   ├── .env.example
│   ├── requirements.txt
│   ├── run.py
│   ├── bug_fixer.db                  # SQLite database (auto-created)
│   └── app/
│       ├── main.py
│       ├── config.py                 # Pydantic settings from .env
│       ├── database.py               # SQLAlchemy async engine
│       ├── models/
│       │   ├── analysis.py           # AnalysisRequest, AnalysisResult, CodeFix, RootCause, etc.
│       │   ├── bug.py                # BugDetails
│       │   └── history.py            # AnalysisHistoryDB (SQLAlchemy), HistoryEntry (Pydantic)
│       ├── routes/
│       │   ├── analysis.py           # POST /api/analysis/run
│       │   ├── bugs.py               # POST /api/bugs/fetch
│       │   ├── history.py            # GET/DELETE /api/history/, GET /api/history/stats/summary
│       │   ├── settings.py           # GET/PUT /api/settings/
│       │   └── source.py             # POST /api/source/validate
│       ├── services/
│       │   ├── ai_service.py         # Calls Ollama / OpenAI
│       │   ├── analysis_service.py   # Orchestrates full pipeline
│       │   ├── history_service.py    # Save/load from SQLite
│       │   ├── jira_service.py       # Fetches Jira issues
│       │   ├── log_service.py        # Downloads/parses log files
│       │   └── source_service.py     # Resolves source path (local/git)
│       └── utils/
│           ├── file_utils.py         # scan_source_tree, search_files_by_keyword
│           └── parser.py             # parse_bug_description, extract_keywords_from_bug
└── frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── Dashboard.tsx         # Stats + recent analyses
    │   │   ├── AnalyzePage.tsx       # Bug analysis form + results
    │   │   ├── HistoryPage.tsx       # Paginated history list
    │   │   ├── AnalysisDetailPage.tsx # Full result view + download
    │   │   └── SettingsPage.tsx      # Jira/AI/Source config
    │   ├── components/
    │   │   └── BugAnalyzer/
    │   │       ├── BugForm.tsx        # Input form (bug ID, source path, context)
    │   │       ├── BugInfo.tsx        # Bug details card
    │   │       ├── RootCauseCard.tsx  # Root cause display
    │   │       ├── FixCard.tsx        # Code diff display
    │   │       └── AnalysisLog.tsx    # Live analysis log
    │   ├── services/api.ts            # All API calls (axios)
    │   └── types/index.ts             # TypeScript interfaces
```

---

## How to Run

### First Time
```bash
cd ~/Desktop/Ai_Bug_Fixer_Tool
./start.sh
```
This automatically creates the Python venv, installs all deps, runs `npm install`, and starts both servers.

### Subsequent Runs
```bash
# Kill any stale processes
lsof -ti:8000 | xargs kill 2>/dev/null
lsof -ti:5173 | xargs kill 2>/dev/null
./start.sh
```

### Access
- **Frontend UI**: http://localhost:5173
- **Backend API**: http://localhost:8000
- **API Health**: http://localhost:8000/api/health

---

## Environment Variables (backend/.env)

```env
JIRA_URL=https://ccp.sys.comcast.net
JIRA_EMAIL=                          # Leave EMPTY for PAT auth (Data Center)
JIRA_API_TOKEN=<your-PAT-token>      # 1-day expiry — regenerate at Profile > Personal Access Tokens

AI_PROVIDER=ollama
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=deepseek-coder-v2:16b

DATABASE_URL=sqlite+aiosqlite:///./bug_fixer.db
```

> **Note:** JIRA PAT tokens expire in 1 day. Regenerate at:
> https://ccp.sys.comcast.net → Profile → Personal Access Tokens → Create Token

---

## Jira Authentication

- **Type**: Self-hosted Jira Data Center (https://ccp.sys.comcast.net)
- **Auth method**: Personal Access Token (PAT) as Bearer token
- **How it works in code**: If `JIRA_EMAIL` is empty, the `jira` library is initialized with `token_auth=<PAT>` (sends `Authorization: Bearer <token>`). If email contains `@`, falls back to basic auth (for Jira Cloud).

```python
# jira_service.py
if jira_email and "@" in jira_email:
    return JIRA(server=jira_url, basic_auth=(jira_email, jira_token))
else:
    return JIRA(server=jira_url, token_auth=jira_token)
```

---

## AI Setup (Ollama)

- **Ollama version**: 0.23.1 (installed via Homebrew)
- **Model**: `deepseek-coder-v2:16b` (~8.9 GB — already downloaded)
- **Ollama must be running**: `ollama serve` (started automatically by the tool on first use or manually)
- **Why Ollama**: Free, local, private — no API key needed, internal Comcast code stays on-device

### Ollama Settings in ai_service.py
```python
options={
    "temperature": 0.1,   # Low = more deterministic / precise
    "num_ctx": 32768,     # 32K context window for large files
}
timeout = 600.0           # 10 min timeout for large codebases
```

---

## Analysis Pipeline (Step-by-Step)

```
1. Fetch bug from Jira (REST API v2)
   └── Parses: title, description, steps-to-reproduce, actual result, expected result, error logs
   └── Also searches issue comments for log content

2. Parse Jira wiki markup (strip {code}, {noformat}, h1., *bold*, etc.)
   └── parser.py: _strip_jira_markup(), parse_bug_description()

3. AI: Understand the bug
   └── ai_service.py: understand_bug()
   └── Returns: summary, category, severity, suspected_components, investigation_plan

4. Resolve source code path (local/Gerrit/GitHub)
   └── Saves source_mode + source_path in AnalysisResult for history

5. Scan source tree
   └── file_utils.py: scan_source_tree()
   └── Picks up: .c .h .cpp .sh .py .json .conf .properties .xml .yaml .txt
   └── Also picks up: init.d/* and lib/rdk/* scripts (no extension, shebang-detected)

6. Keyword extraction + source search
   └── parser.py: extract_keywords_from_bug()
   └── Extracts: filenames, URLs, MACRO_NAMES, camelCase, snake_case, quoted strings
   └── Searches all source files for each keyword
   └── Keyword-matched files get PRIORITY in the AI file list

7. AI: Select relevant files
   └── ai_service.py: identify_relevant_files()
   └── Receives: bug info + keyword matches per file + full file list

8. Read file contents (top 15 relevant files)
   └── Source code is sent with LINE NUMBERS for AI precision

9. AI: Root cause analysis + fix suggestions
   └── ai_service.py: analyze_bug_and_suggest_fixes()
   └── Strict prompt: only reference code visible in provided files, copy-paste exact lines
   └── Returns: root_cause (file, lines, description, evidence) + 2–3 fixes with original/fixed code

10. Save to SQLite history
    └── Stores: bug_id, title, status, source_path, source_mode, root_cause_summary,
                fixes_count, confidence, files_analyzed, duration, full_result_json
```

---

## Key Bugs Fixed During Development

### 1. `zsh: command not found: python`
- **Cause**: macOS uses `python3`, not `python`
- **Fix**: All scripts use `python3` explicitly

### 2. `No module named 'uvicorn'` / `No module named 'greenlet'`
- **Cause**: Running Python outside the virtual environment; `greenlet` missing from requirements
- **Fix**: Always activate venv first; added `greenlet==3.1.1` to `requirements.txt`

### 3. Vite import error `../../services/api`
- **Cause**: Pages are in `src/pages/` (one level deep), but imports used two levels (`../../`)
- **Fix**: Changed all page imports to `../services/api`, `../types/index`

### 4. Jira 401 AUTHENTICATED_FAILED
- **Cause**: Self-hosted Jira DC requires PAT Bearer auth, not basic auth (email+token)
- **Fix**: `jira_service.py` detects empty email → uses `token_auth=<PAT>`
- **Symptom to watch**: `X-AUSERNAME: anonymous` in response headers = token expired or wrong

### 5. AI giving random/unrelated fixes
- **Root cause 1**: Wrong source directory — `generic-26Q1_sprint (1)` has only LED manager code; the relevant overlay/partnerid scripts are in `generic-refs_heads_26Q1_sprint`
- **Root cause 2**: Jira description uses wiki markup ({code}, {noformat}) which broke the section parser
- **Root cause 3**: AI prompt too generic — didn't enforce "only use code you can see"
- **Root cause 4**: init.d scripts and `lib/rdk/` scripts had no file extensions → not scanned
- **Fixes applied**:
  - Added `_strip_jira_markup()` to parser
  - Added `extract_keywords_from_bug()` — searches source files for bug-relevant terms
  - Rewrote AI prompts to be strict: "ONLY reference code visible in provided files"
  - Added line numbers to source code sent to AI
  - Extended scanner to detect shebang-based scripts without extensions
  - Added `.properties`, `.txt` to config extensions

### 6. Port already in use on restart
- **Fix**: `lsof -ti:8000 | xargs kill` before starting

---

## Features Added Over Sessions

### Core (Built from Scratch)
- Full-stack app (React + FastAPI) — 57 files created
- Jira bug fetch with PAT auth for self-hosted DC
- Source code scanner for C/C++, shell scripts, configs
- AI analysis via Ollama (local, free, private)
- Analysis history with SQLite persistence
- Settings page (Jira/AI/Source config with connection test)
- Dark-themed UI with Tailwind CSS

### Session Enhancements
- **Ollama setup**: Auto-detected `deepseek-coder-v2:16b` already on machine (better than codellama)
- **Jira PAT auth fix**: Works correctly with Comcast self-hosted Jira DC
- **AI accuracy improvements**:
  - Jira wiki markup stripping in description parser
  - Keyword extraction from bug text → source file search
  - init.d / lib/rdk script scanning (no extension, shebang detection)
  - Strict "grounded" AI prompts
  - Line-numbered source code in AI context
  - 32K context window + temperature 0.1
- **History enhancements**:
  - Source directory path saved and displayed per history entry
  - Download analysis report as `.txt` file (shareable via email/Slack)
  - Copy Link button
  - Re-Analyze button (pre-fills form with same bug ID + source path)
- **Dashboard stats**: Total analyses, completed, total fixes, avg confidence, files analyzed, avg duration
- **Analysis detail page**: Bug understanding section, meta info bar, full fix display with diffs

---

## Source Code Directory Guide

When running analysis on RDKC bugs, choose the right source directory:

| Source Dir | Contains | Use For |
|-----------|----------|---------|
| `generic-26Q1_sprint (1)` | LED manager C code (14 files) | LED/lighting bugs |
| `generic-refs_heads_26Q1_sprint` | 139 files: overlay, provisioning, partnerid, init.d services, lib/rdk scripts | Most RDKC camera bugs |

**Full path**: `/Users/smohid183@apac.comcast.com/Desktop/RDKC-Code/generic-refs_heads_26Q1_sprint`

---

## API Endpoints Reference

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/health` | Health check + AI provider + Jira status |
| POST | `/api/bugs/fetch` | Fetch Jira bug by ID |
| POST | `/api/analysis/run` | Run full analysis pipeline |
| GET | `/api/history/` | Paginated history list |
| GET | `/api/history/stats/summary` | Dashboard stats |
| GET | `/api/history/{id}` | Full analysis result |
| GET | `/api/history/{id}/report` | Download `.txt` report |
| DELETE | `/api/history/{id}` | Delete one entry |
| DELETE | `/api/history/` | Clear all history |
| POST | `/api/source/validate` | Validate local source path |
| GET | `/api/settings/` | Get current settings |
| PUT | `/api/settings/` | Update settings |
| POST | `/api/settings/test-jira` | Test Jira connection |
| POST | `/api/settings/test-ai` | Test AI connection |

---

## Known Limitations

1. **PAT token expires in 1 day** — must regenerate from Jira → Profile → Personal Access Tokens
2. **Analysis accuracy depends on having the right source directory** — if the repo doesn't contain the relevant files, AI will suggest unrelated fixes
3. **Ollama is slow on large codebases** — `deepseek-coder-v2:16b` takes 20–60s depending on file count
4. **No streaming responses** — analysis result appears all at once after full completion
5. **Single user** — no authentication; tool is intended for local use only

---

## Troubleshooting

| Symptom | Cause | Fix |
|---------|-------|-----|
| `401 AUTHENTICATED_FAILED` from Jira | PAT token expired | Regenerate PAT at Jira → Profile → Personal Access Tokens, update in Settings |
| `X-AUSERNAME: anonymous` in Jira response | Same as above | Same fix |
| AI gives unrelated fixes | Wrong source directory | Use `generic-refs_heads_26Q1_sprint` for RDKC camera bugs |
| `All connection attempts failed` | Ollama not running | Run `ollama serve` in terminal |
| Port 8000 already in use | Previous backend still running | `lsof -ti:8000 \| xargs kill` |
| Port 5173 already in use | Previous frontend still running | `lsof -ti:5173 \| xargs kill` |
| `No module named 'greenlet'` | venv not activated or dep missing | `source venv/bin/activate && pip install greenlet` |
| Frontend shows blank page | Vite import path error | Check browser console for `../../` vs `../` import issues |

---

## Session Updates (May 2026)

### AI Provider Switch — Comcast LLM Gateway
- Switched from local Ollama (`deepseek-coder-v2:16b`) to **Comcast LLM Gateway** (OpenAI-compatible)
- Model: `gpt-4o`
- Endpoint: `https://api.context.flow.cnap.comcast.net/modelgw/models/openai/v1`
- Updated in `backend/.env`: `AI_PROVIDER=openai`, `LLM_API_KEY`, `OPENAI_API_BASE`
- Config priority: `backend/.env` (highest, via `load_dotenv`) → `backend/config/*.yaml` → defaults

### Dynamic Jira Filter ID
- **Files**: `backend/app/models/analysis.py`, `backend/app/services/jira_classifier_service.py`
- `JiraBatchResult.filter_id` changed from hardcoded `"443047"` to required field
- `fetch_filter_tickets()` and `classify_filter()` now accept dynamic `filter_id` parameter
- Users can enter any filter ID instead of a fixed one

### Repo Lookup — Single Ticket
- **Backend**: `POST /api/analysis/repo-lookup` — accepts `bug_id`, classifies ticket into RDK component, maps to GitHub repo
- **Models**: `RepoLookupRequest`, `RepoLookupResult` (includes `issue_key`, `assigned_component`, `github_repo`, `github_url`, `all_predictions`)
- **Service**: `classify_single_ticket(bug_id)` in `jira_classifier_service.py`
- **Frontend**: `lookupRepo(bugId)` in `api.ts`

### Repo Lookup — Filter-Based (Bulk)
- **Backend**: `POST /api/analysis/repo-lookup-filter` — accepts `filter_id`, returns repo mapping for all tickets
- **Models**: `FilterRepoLookupRequest`, `FilterRepoLookupResult`
- **Service**: `classify_filter_repos(filter_id)` in `jira_classifier_service.py`
- **Frontend**: `lookupRepoByFilter(filterId)` in `api.ts`
- Classification uses `one_line_metadata_v2.csv` for component metadata and `Repo_metadata.csv` for component→GitHub repo mapping

### Dashboard Charts
- **Backend**: `GET /api/history/stats/charts` in `backend/app/routes/history.py`
  - `analysis_trend` — 30-day daily analysis count
  - `status_distribution` — completed vs failed counts
  - `confidence_distribution` — bucketed (0-25%, 25-50%, 50-75%, 75-100%)
- **Frontend**: 3 `recharts` charts in `frontend/src/pages/Dashboard.tsx`:
  1. Analysis Trend (AreaChart)
  2. Success Rate (PieChart)
  3. Fix Confidence (BarChart)
- **Dependency**: Installed `recharts` package

### Analyze Bug — Combined Single + Filter Mode
- **File**: `frontend/src/pages/AnalyzePage.tsx`
- Toggle: **Single Ticket** / **Jira Filter**
- Single mode: BugForm → full analysis results (root cause, fixes, Jira comment posting)
- Filter mode: Enter Jira Filter ID → batch analysis with expandable ticket cards
- Helper components: `BatchTicketCard`, `BatchFixSummary`
- Each ticket card shows: status icon, component badge, GitHub link, AI understanding, root cause, suggested fixes, analysis log

### Repo Lookup — Combined Ticket + Filter Mode
- **File**: `frontend/src/pages/RepoLookupPage.tsx`
- Toggle: **Single Ticket** / **Jira Filter**
- Ticket mode: Enter bug ID → AI classifies → shows GitHub repo URL + all AI predictions with confidence %
- Filter mode: Enter filter ID → summary grid (total, found, no mapping) + expandable `TicketResult` cards

### Dashboard Quick-Start Cards
- **File**: `frontend/src/pages/Dashboard.tsx`
- "Analyze a Bug" card → links to `/analyze`
- "Repo Lookup" card → links to `/repo-lookup`

### Frontend Types
- **File**: `frontend/src/types/index.ts`
- Added `RepoLookupResult` interface: `issue_key`, `summary`, `assigned_component`, `github_repo`, `github_url`, `all_predictions`, `error`
- Added `FilterRepoLookupResult` interface: `filter_id`, `total_tickets`, `items: RepoLookupResult[]`

### Sidebar — Current State
- **File**: `frontend/src/components/Layout/Sidebar.tsx`
- 5 nav items: Dashboard, Analyze Bug, Repo Lookup, History, Settings

### Routes — Current State
- **File**: `frontend/src/App.tsx`
- `/` → Dashboard, `/analyze` → AnalyzePage, `/repo-lookup` → RepoLookupPage
- `/jira-batch` → redirects to `/analyze`, `/history` → HistoryPage, `/settings` → SettingsPage

### Bug Fixes
- Fixed missing closing triple-quote in `backend/app/routes/history.py` `get_analysis_detail` docstring (caused `SyntaxError` crash)
- Fixed 401 Jira errors by updating tokens in `backend/.env` (highest priority config layer)

### Updated API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/analysis/repo-lookup` | Single ticket → classify component → GitHub repo |
| POST | `/api/analysis/repo-lookup-filter` | Filter → bulk repo lookup for all tickets |
| GET | `/api/history/stats/charts` | Chart data (trend, status, confidence) |

### Files Created (Still in Project, Currently Unused)

| File | Purpose |
|------|---------|
| `frontend/src/pages/RepoFilterPage.tsx` | Standalone filter-based repo lookup (from tab separation attempt) |
| `frontend/src/pages/JiraBatchPage.tsx` | Standalone Jira filter analysis (original, merged into AnalyzePage) |

---

## Versioning

### Current Version: **v1.0.0** (Baseline)

All changes documented above are part of v1.0.0. This is the base working code.

### How to Update the Version

1. Edit **one file**: `backend/app/version.py`
   ```python
   APP_VERSION = "1.1.0"  # change this
   ```
2. The version propagates automatically to:
   - Backend FastAPI app (`/docs` page header)
   - `GET /api/health` response → `"version": "1.1.0"`
   - Frontend sidebar (fetches from health endpoint on load)

### Versioning Rules (Semantic Versioning)

| Change Type | Version Bump | Example |
|-------------|-------------|---------|
| New feature (page, endpoint, integration) | **MINOR** `x.Y.0` | 1.0.0 → 1.1.0 |
| Bug fix, small tweak, config change | **PATCH** `x.y.Z` | 1.1.0 → 1.1.1 |
| Breaking change, major rewrite | **MAJOR** `X.0.0` | 1.1.1 → 2.0.0 |

### Version File Location
```
backend/app/version.py    ← Single source of truth
```

### Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | May 2026 | Baseline: Analyze Bug (single + filter), Repo Lookup (ticket + filter), Dashboard with charts, Comcast LLM Gateway, dynamic filter IDs, history/stats/charts endpoints |
