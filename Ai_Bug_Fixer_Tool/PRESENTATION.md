# AI Bug Fixer Tool — Team Presentation

---

## Slide 1 — The Problem

**Every bug fix starts with the same painful manual loop:**

1. Open Jira → read the ticket → understand what broke
2. Search the codebase manually for the relevant files
3. Read through dozens of files trying to trace the issue
4. Figure out what changed, what's wrong, where exactly
5. Write the fix, verify it makes sense
6. Repeat for every single bug

**This wastes 30–60 minutes per bug just on investigation — before a single line is fixed.**

---

## Slide 2 — What We Built

> **An AI-powered bug analysis tool that takes a Jira ticket ID,
> scans your local source code, and automatically identifies
> the root cause with 2–3 ranked code fix suggestions.**

You give it:
- A **Jira bug ID** (e.g. `RDKC-12345`)
- The **path to your source code** on your machine

It gives you back:
- What the bug is about (plain English summary)
- Which **exact file and line** is the root cause
- **2–3 specific code fixes** with original vs fixed code diff
- A **downloadable report** you can share with your team

---

## Slide 3 — Live Demo Flow

```
User enters:  RDKC-12625
              /Desktop/RDKC-Code/generic-refs_heads_26Q1_sprint

Tool does:
  [1] Fetches full bug details from Jira (title, description, logs, steps)
  [2] Scans 139 source files (shell scripts, C code, configs, init.d services)
  [3] Extracts keywords from bug: "partnerid", "overlay", "xfinity logo"
  [4] Searches all 139 files for those keywords → finds 5 matching files
  [5] AI reads those files + bug description
  [6] AI returns:
        Root cause: lib/rdk/start_overlay.sh — line 47
        Fix 1 (90% confidence): Add partnerid.txt existence check before overlay start
        Fix 2 (75% confidence): Handle provisioning-config-service restart event

Total time: ~40 seconds
```

---

## Slide 4 — Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                    WEB BROWSER                      │
│         React UI  (http://localhost:5173)            │
│   Dashboard │ Analyze │ History │ Settings           │
└─────────────────────┬───────────────────────────────┘
                      │  HTTP / REST API
┌─────────────────────▼───────────────────────────────┐
│               FASTAPI BACKEND                        │
│              (http://localhost:8000)                 │
│                                                      │
│  ┌──────────┐  ┌───────────┐  ┌──────────────────┐  │
│  │  Jira    │  │  Source   │  │   AI Service     │  │
│  │ Service  │  │ Scanner   │  │  (Ollama local)  │  │
│  └──────────┘  └───────────┘  └──────────────────┘  │
│                                                      │
│              SQLite Database                         │
│           (analysis history)                         │
└─────────────────────────────────────────────────────┘
                      │
┌─────────────────────▼───────────────────────────────┐
│                 OLLAMA                               │
│        deepseek-coder-v2:16b model                  │
│           Runs 100% locally on your Mac             │
│              No internet needed                     │
└─────────────────────────────────────────────────────┘
```

---

## Slide 5 — The AI: What Model, Why, How

### Model Used: `deepseek-coder-v2:16b`
- Made by **DeepSeek AI** — open source, free to use
- **16 billion parameters** — large enough to understand complex codebases
- Specialized in **code understanding and generation**
- Size: **8.9 GB** — runs on your Mac (no GPU needed, uses CPU + unified memory)
- Runs via **Ollama** — a local model runner (like Docker but for AI models)

### Why Ollama (local AI) instead of ChatGPT / OpenAI?
| | Ollama (Local) | OpenAI API |
|--|--|--|
| Cost | **Free** | ~$0.01–0.10 per analysis |
| Privacy | **100% local — code never leaves your machine** | Code sent to OpenAI servers |
| Internet | Not required after download | Required always |
| Speed | 20–60s per analysis | 5–15s per analysis |
| Data security | ✅ Safe for internal Comcast code | ⚠️ Risk of code leakage |

> **Critical for us**: Since we're analyzing internal Comcast / RDKC code, sending it to a third-party AI API (OpenAI, Claude, Gemini) would be a security concern. Ollama keeps everything on your machine.

---

## Slide 6 — How the AI Is Used (3 Stages)

The AI is called **3 times** per analysis, each with a different purpose:

### Stage 1 — Bug Understanding
**Goal**: Read the Jira ticket and understand the issue before touching any code.

**Input to AI**:
- Bug title, description, steps to reproduce, expected/actual result, error logs

**AI Output**:
```json
{
  "summary": "Xfinity logo disappears from live stream when partnerid.txt is removed",
  "category": "logic_error",
  "severity": "Medium — visual regression on Xcam3 only",
  "suspected_components": ["overlay-service", "provisioning-config-service"],
  "investigation_plan": "1. Check how overlay reads partnerid.txt ..."
}
```

---

### Stage 2 — File Selection
**Goal**: From 139 source files, pick the 10–15 most relevant ones to avoid sending too much code.

**Input to AI**:
- Bug title + description
- List of all 139 file paths
- **Keyword match results** (which files contain bug-relevant terms like "partnerid", "overlay")

**AI Output**:
```json
["lib/rdk/start_overlay.sh", "etc/init.d/overlay-service",
 "lib/rdk/getPartnerId.sh", "etc/init.d/provisioning-config-service",
 "lib/rdk/start_provisioning_polling.sh"]
```

> **Key innovation**: Before asking the AI, we first search the source code for keywords extracted from the bug description. Files with keyword hits get priority — the AI doesn't have to guess blindly from filenames alone.

---

### Stage 3 — Root Cause Analysis + Fix Generation
**Goal**: Read the actual source code and produce precise, evidence-based fix suggestions.

**Input to AI**:
- Full bug report (all fields)
- **Actual source code with line numbers** from the selected files

**AI Output**:
```json
{
  "root_cause": {
    "file_path": "lib/rdk/start_overlay.sh",
    "line_range": "45-52",
    "description": "Overlay service starts without checking if partnerid.txt exists",
    "evidence": "Line 47: start_overlay_process — no guard for missing partnerid.txt"
  },
  "fixes": [
    {
      "fix_id": 1,
      "title": "Add partnerid.txt existence check before overlay start",
      "confidence": 0.90,
      "original_code": "start_overlay_process",
      "fixed_code": "[ -f /opt/usr_config/partnerid.txt ] && start_overlay_process",
      "explanation": "Guard overlay startup on partnerid.txt presence to prevent logo disappearing"
    }
  ]
}
```

---

## Slide 7 — Smart Keyword Search (Our Secret Sauce)

**The problem with naive AI approaches**: Give the AI a list of 139 filenames and ask "which are relevant?" — it guesses based on names alone and often gets it wrong.

**Our approach**:

```
Bug title: "Xfinity logo disappeared when partnerid.txt removed"
Bug description: "...overlay service... /opt/usr_config/partnerid.txt... provisioning-config-service restart..."

Step 1: Extract keywords automatically
  → "partnerid", "partnerid.txt", "overlay", "provisioning", "xfinity", "RDKC"

Step 2: Search ALL 139 source files for each keyword
  → lib/rdk/start_overlay.sh           contains "overlay" (12 matches)
  → lib/rdk/getPartnerId.sh            contains "partnerid" (8 matches)
  → etc/init.d/provisioning-config-service  contains "provisioning" (5 matches)
  → lib/rdk/start_provisioning_polling.sh   contains "partnerid" (3 matches)

Step 3: Give AI the MATCHED files + the full file list
  → AI now has concrete evidence to make correct file selection
```

This means the AI sees **which files actually contain the bug-related code** before it even reads the code — drastically improving accuracy.

---

## Slide 8 — AI Prompt Engineering (Why It Matters)

One of the biggest challenges: **AI models hallucinate** — they invent code, filenames, and fixes that don't exist.

**Before (bad prompt)**:
> "Analyze this bug and the source code. Find the root cause and suggest fixes."
> → AI invents function names, makes up file paths, suggests generic fixes unrelated to the code

**After (our strict grounded prompt)**:
> "You are given actual source files. ONLY reference code that appears in the provided files.
> Quote EXACT lines — do not paraphrase. If you cannot find relevant code, say so.
> Your original_code must be a copy-paste from the files above."
> → AI stays grounded, references real lines, gives actionable fixes

**Other prompt techniques used**:
- Line numbers in source code: `47 | start_overlay_process` → AI can say "line 47"
- Temperature = 0.1 (low randomness = more deterministic, consistent answers)
- 32K token context window (can fit ~25,000 lines of code in one call)

---

## Slide 9 — Features Walkthrough

### Dashboard
- **Live stats**: Total analyses run, fixes suggested, avg confidence score, files scanned
- **System status**: AI provider connected, Jira connected
- **Recent analyses** with one-click access

### Analyze Page
- Enter bug ID (or full Jira URL like `https://ccp.sys.comcast.net/browse/RDKC-12625`)
- Select source code folder
- Optional: paste log file URL or path, add context notes (recent changes, environment info)
- See live analysis log as steps complete

### History Page
- All past analyses with status, confidence score, root cause summary
- **Source directory path** shown for each entry (so you know which repo was scanned)
- **Download Report** button → `.txt` file with full analysis (shareable via email/Slack)
- **Re-Analyze** button → opens Analyze page pre-filled with same bug ID + source path

### Analysis Detail Page
- Bug understanding summary + category + suspected components
- Root cause: exact file, line range, evidence quote
- 2–3 ranked fixes with original code → fixed code diff
- Full analysis log (shows every step)

### Settings Page
- Configure Jira URL, PAT token (with one-click connection test)
- Switch AI provider (Ollama ↔ OpenAI) and model
- Set default source path

---

## Slide 10 — What's Scanned (File Types)

The source scanner handles all relevant file types in RDKC / embedded projects:

| Type | Extensions / Detection |
|------|----------------------|
| C / C++ source | `.c`, `.h`, `.cpp`, `.cc`, `.cxx`, `.hpp` |
| Shell scripts | `.sh`, `.bash`, `.zsh`, `.ksh` |
| Init.d services | No extension — detected by shebang (`#!/bin/sh`) |
| lib/rdk scripts | No extension — detected by shebang |
| Python | `.py` |
| Config files | `.conf`, `.cfg`, `.ini`, `.xml`, `.yaml`, `.json` |
| Properties | `.properties`, `.env`, `.txt` |
| Build files | `.mk`, `.mak` |

> **This is important for RDKC**: Files like `overlay-service`, `provisioning-config-service`, `init-functions` in `etc/init.d/` have no extension — they're now correctly detected and included.

---

## Slide 11 — Security & Privacy

| Concern | How We Handle It |
|---------|-----------------|
| Comcast source code privacy | AI runs **100% locally** via Ollama — no code ever sent to external servers |
| Jira credentials | Stored in local `.env` file (gitignored), never logged or transmitted |
| PAT token security | Used only for Jira REST API calls, not stored in DB |
| Analysis data | Stored in local SQLite file (`bug_fixer.db`) on your machine only |
| Network traffic | Only outbound: Jira REST API calls (internal network) |

---

## Slide 12 — Potential Team Use Cases

| Scenario | How This Tool Helps |
|----------|-------------------|
| QA files a bug → Dev investigates | Dev runs analysis → gets root cause + fix in 40s instead of 30 min |
| New engineer on the team | Points tool at unfamiliar codebase → understands where the bug is immediately |
| Bug triage meetings | Pre-analyze all open bugs overnight → come to meeting with root cause already identified |
| Cross-platform bug (e.g. Xcam3 vs Xcam2) | Run analysis for each platform's source separately → compare results |
| Code review | Reviewer runs analysis on the bug the PR claims to fix → validates the fix targets the right code |

---

## Slide 13 — How to Get Started

### Requirements
- macOS with at least 16 GB RAM (for the AI model)
- Ollama installed: `brew install ollama`
- Model downloaded: `ollama pull deepseek-coder-v2:16b` (~8.9 GB, one-time)
- Python 3.13, Node.js 18+
- Access to https://ccp.sys.comcast.net (Jira)

### Run It
```bash
cd ~/Desktop/Ai_Bug_Fixer_Tool
./start.sh
# Open http://localhost:5173
```

### First Analysis
1. Go to **Settings** → paste your Jira PAT token → Test Connection
2. Go to **Analyze** → enter a bug ID (e.g. `RDKC-12625`)
3. Set source path to your local RDKC code folder
4. Click **Analyze Bug** → wait ~40s → see results

---

## Slide 14 — What's Next (Possible Improvements)

| Feature | Value |
|---------|-------|
| Multi-directory scan | Scan multiple source repos at once for cross-component bugs |
| Auto PAT refresh | Detect expired token and prompt renewal automatically |
| Streaming analysis log | Show AI thinking in real-time instead of waiting for full result |
| Git blame integration | Show who last modified the root cause file/line |
| Patch file export | Generate a `.patch` file ready to apply with `git apply` |
| Batch analysis | Run overnight on all open bugs in a sprint |
| Model comparison | Run same bug on multiple AI models and compare results |
| Team sharing | Deploy as a shared internal web service for the whole team |

---

## Summary

> **The AI Bug Fixer Tool automates the investigation phase of bug fixing.**
> It reads your Jira ticket, searches your actual source code for relevant files,
> and uses a local AI model to pinpoint the root cause and generate precise, 
> evidence-based fix suggestions — all in under 60 seconds,
> with your code never leaving your machine.
