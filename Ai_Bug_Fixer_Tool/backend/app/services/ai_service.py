import json
import logging
from typing import Optional
import httpx
from openai import AsyncOpenAI

from app.config import settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are a precise code analysis assistant. Your #1 rule: ONLY reference code, files, and lines that are explicitly provided to you. NEVER invent file names, function names, variable names, or code that you don't see in the provided source files.

Key principles:
- Read the bug description VERY carefully. Understand exactly what needs to change.
- Map the bug description to the ACTUAL source code provided. Find the specific lines that are relevant.
- If the bug is about changing a value (URL, config, string), find WHERE that value currently exists in the code.
- If the bug is about fixing logic, trace the exact code flow in the provided files.
- ONLY suggest fixes for code that you can see in the provided source files.
- Quote the EXACT original code from the files — do not paraphrase or approximate.
- Your fixes must be minimal and precise — change only what's needed to fix the bug.

Always format your response as valid JSON matching the requested schema."""

FIX_ANALYSIS_PROMPT = """You are given a bug report, its detected type, and the actual source code files.

{feedback_block}## Bug Report
**Title:** {bug_title}
**Bug Type:** {bug_type}
**Specific Hint:** {bug_hint}

**Full Description:**
{bug_description}

**Steps to Reproduce:** {steps_to_reproduce}
**Actual Result:** {actual_result}
**Expected Result:** {expected_result}

**Error Logs / Additional Info:**
{error_logs}

## Source Code Files
{source_code}

## STEP-BY-STEP INSTRUCTIONS

### If Bug Type is "value_change" (changing a constant/timer/config value):
1. Find every occurrence of the OLD value in the source code (search for the number/string)
2. Find every `#define`, `const`, variable assignment, or config entry with that value
3. Change ONLY those specific lines — do not touch any logic
4. If the bug is about time (e.g. 12hrs → 1hr), look for the value in SECONDS (12hr=43200, 1hr=3600)
   and also in other units. Check both C/C++ source files AND .conf/.properties files.

### If Bug Type is "config_change":
1. Find the config key/URL/parameter in .conf, .properties, .xml, .yaml files first
2. Then check if it is hardcoded in .c/.cpp/.h files
3. Change only the specific entry

### If Bug Type is "crash" or "logic_fix":
1. Trace the code flow in the provided files
2. Find the specific line that causes the crash or wrong behavior
3. Suggest the minimal fix

## CRITICAL RULES (apply to ALL bug types)
- original_code MUST be an EXACT copy-paste from the source files — never invented
- fixed_code must be the MINIMAL change — only what's needed, nothing extra
- If you cannot find the relevant code in the provided files, say so clearly in root_cause.description
- Do NOT suggest generic refactoring or unrelated improvements
- Rank fixes by confidence: Fix 1 = most certain (highest confidence), Fix 2 = alternative approach, Fix 3 = possible/speculative

## FIX STRATEGY — provide exactly 3 distinct fixes:
- **Fix 1 (PRIMARY):** The most direct, minimal change to eliminate the bug. Highest confidence.
- **Fix 2 (ALTERNATIVE):** A different location or approach that could also fix the bug (e.g. fix in .conf file instead of .c, or guard the call instead of fixing the value). Medium confidence.
- **Fix 3 (DEFENSIVE):** A broader or more defensive fix — add a null check, add a fallback, or fix a related adjacent issue that contributes to the bug. Lower confidence but adds robustness.

If you can only find 1 or 2 distinct fixes, still return all 3 array entries — set confidence lower and explain what additional file or info would be needed to confirm the 3rd fix.

Respond with ONLY valid JSON:
{{
  "root_cause": {{
    "file_path": "exact/path/from/source/files/above.c",
    "line_range": "42-55",
    "description": "Clear description referencing actual code found",
    "evidence": "EXACT line(s) from the source code proving this is the issue",
    "related_files": ["other/file/from/above.h"]
  }},
  "fixes": [
    {{
      "fix_id": 1,
      "title": "Primary fix — [short description]",
      "description": "What changes and why — most direct solution",
      "confidence": 0.9,
      "file_path": "exact/path/from/source/files/above.c",
      "original_code": "EXACT code from the file — copy-paste, preserve whitespace and indentation",
      "fixed_code": "Corrected version with minimal changes",
      "explanation": "Why this change fixes the bug",
      "risk_level": "low"
    }},
    {{
      "fix_id": 2,
      "title": "Alternative fix — [short description]",
      "description": "Different file or approach that also addresses the root cause",
      "confidence": 0.7,
      "file_path": "exact/path/from/source/files/above.conf",
      "original_code": "EXACT code from the file",
      "fixed_code": "Corrected version",
      "explanation": "Why this alternative also resolves the issue",
      "risk_level": "medium"
    }},
    {{
      "fix_id": 3,
      "title": "Defensive fix — [short description]",
      "description": "Broader or defensive change that prevents recurrence or related issues",
      "confidence": 0.5,
      "file_path": "exact/path/from/source/files/above.c",
      "original_code": "EXACT code from the file",
      "fixed_code": "More defensive version",
      "explanation": "Why this adds robustness beyond the immediate fix",
      "risk_level": "medium"
    }}
  ]
}}"""

FILE_RELEVANCE_PROMPT = """Given this bug report, identify which source files are most likely to contain the code that needs to be fixed.

## Bug Report
**Title:** {bug_title}
**Bug Type:** {bug_type}
**Description:** {bug_description}
**Error Logs:** {error_logs}

## Keywords found in source code
{keyword_matches}

## All Available Source Files
{file_list}

## Selection Rules
- ALWAYS include .h header files — constants and #defines are usually there
- ALWAYS include .conf, .properties, .xml, .yaml, .ini files — timer/config values live here
- If bug_type is "value_change": prioritize files whose names contain the bug subject keywords
  (e.g. "cert", "renewal", "timer", "interval", "schedule", "config")
- If bug_type is "crash": prioritize .c/.cpp files, look at call stack hints in error logs
- Prioritize files that have the most keyword matches
- Return 8-15 files — include both the likely source file AND its header (.h)

Return ONLY a JSON array of file paths from the list above:
["path/to/file1.c", "path/to/file1.h", "path/to/config.conf", ...]"""

BUG_UNDERSTANDING_PROMPT = """Analyze this bug report and error logs to understand the issue BEFORE suggesting any fixes.

## Bug Information
**Title:** {bug_title}
**Description:** {bug_description}
**Steps to Reproduce:** {steps_to_reproduce}
**Actual Result:** {actual_result}
**Expected Result:** {expected_result}

## Error Logs / Crash Info
{error_logs}

## Log Analysis (extracted error lines)
{log_errors}

## User Context (if provided)
{user_context}

## Instructions
1. Summarize what the bug is about in plain language
2. Categorize the bug type
3. Assess severity
4. Identify suspected components/modules
5. List key error signatures from the logs
6. Ask 2-3 OPTIONAL questions that would help narrow down the root cause (the user may skip these)
7. Outline your investigation plan

Respond with ONLY valid JSON:
{{
  "summary": "Plain language summary of the bug",
  "category": "crash|logic_error|build_failure|ui_issue|performance|memory|concurrency|config",
  "severity_assessment": "Your assessment of impact/severity",
  "suspected_components": ["component1", "component2"],
  "key_error_signatures": ["error signature 1", "error signature 2"],
  "questions_for_user": ["Optional question 1?", "Optional question 2?", "Optional question 3?"],
  "investigation_plan": "Step-by-step plan for investigating this bug"
}}"""


class AIService:
    """Handles AI-powered code analysis using the Comcast LLM Gateway (OpenAI-compatible)."""

    async def _call_openai(self, system_prompt: str, user_prompt: str) -> str:
        base_url = settings.openai_base_url or None
        client = AsyncOpenAI(api_key=settings.openai_api_key, base_url=base_url)
        response = await client.chat.completions.create(
            model=settings.openai_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.2,
            max_tokens=8000,
            response_format={"type": "json_object"},
        )
        return response.choices[0].message.content

    async def call_ai(self, system_prompt: str, user_prompt: str) -> str:
        logger.info(f"Calling Comcast LLM Gateway (gpt-4o) — prompt length: {len(user_prompt)} chars")
        result = await self._call_openai(system_prompt, user_prompt)
        logger.info(f"AI response length: {len(result)} chars")
        logger.debug(f"AI response preview: {result[:500]}")
        return result

    async def identify_relevant_files(
        self, bug_title: str, bug_description: str, error_logs: str, file_list: list[str],
        keyword_matches: list[dict] = None,
        bug_type: str = "logic_fix",
    ) -> list[str]:
        """Use AI to identify which source files are most relevant to the bug."""
        file_list_str = "\n".join(file_list[:200])

        keyword_info = "No keyword matches found."
        if keyword_matches:
            file_keywords: dict = {}
            for m in keyword_matches:
                f = m.get("file", "")
                kw = m.get("keyword", "")
                line = m.get("line_content", "")
                file_keywords.setdefault(f, []).append(f"  keyword='{kw}' line: {line[:120]}")
            kw_lines = []
            for f, matches in list(file_keywords.items())[:20]:
                kw_lines.append(f"**{f}**:")
                kw_lines.extend(matches[:3])
            keyword_info = "\n".join(kw_lines)

        prompt = FILE_RELEVANCE_PROMPT.format(
            bug_title=bug_title,
            bug_description=bug_description,
            error_logs=error_logs or "No error logs provided",
            file_list=file_list_str,
            keyword_matches=keyword_info,
            bug_type=bug_type,
        )

        try:
            result = await self.call_ai(SYSTEM_PROMPT, prompt)
            files = json.loads(result)
            if isinstance(files, list):
                return files[:15]
            if isinstance(files, dict) and "files" in files:
                return files["files"][:15]
        except Exception as e:
            logger.error(f"AI file relevance analysis failed: {e}")

        return []

    async def analyze_bug_and_suggest_fixes(
        self,
        bug_title: str,
        bug_description: str,
        steps_to_reproduce: str,
        actual_result: str,
        expected_result: str,
        error_logs: str,
        source_code: dict[str, str],
        bug_type: str = "logic_fix",
        bug_hint: str = "",
    ) -> dict:
        """Core analysis: send bug + code to AI and get root cause + fixes."""
        source_code_str = ""
        for filepath, content in source_code.items():
            numbered_lines = [f"{i:4d} | {line}" for i, line in enumerate(content.split("\n"), 1)]
            source_code_str += f"\n### File: {filepath}\n```\n{chr(10).join(numbered_lines)}\n```\n"

        feedback_block = ""
        if bug_hint and any(kw in bug_hint for kw in ["PREVIOUS WRONG FIX", "USER FEEDBACK", "⚠️"]):
            feedback_block = (
                "## ⚠️ IMPORTANT — PREVIOUS ANALYSIS WAS WRONG\n"
                f"{bug_hint}\n\n"
                "You MUST take this feedback into account. Do NOT repeat the same wrong fix.\n\n"
            )

        prompt = FIX_ANALYSIS_PROMPT.format(
            bug_title=bug_title,
            bug_description=bug_description,
            steps_to_reproduce=steps_to_reproduce or "Not provided",
            actual_result=actual_result or "Not provided",
            expected_result=expected_result or "Not provided",
            error_logs=error_logs or "No error logs provided",
            source_code=source_code_str,
            bug_type=bug_type,
            bug_hint=bug_hint or "No additional hints.",
            feedback_block=feedback_block,
        )

        try:
            result = await self.call_ai(SYSTEM_PROMPT, prompt)
            return json.loads(result)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse AI response as JSON: {e}")
            return {"error": "AI returned invalid JSON response", "raw": result[:1000] if result else ""}
        except Exception as e:
            logger.error(f"AI analysis failed: {e}")
            return {"error": str(e)}

    async def test_connection(self) -> dict:
        """Test AI provider connection."""
        try:
            result = await self.call_ai(
                "You are a test assistant.",
                'Respond with {"status": "ok", "message": "Connection successful"}',
            )
            parsed = json.loads(result)
            return {"success": True, **parsed}
        except Exception as e:
            return {"success": False, "error": str(e)}

    async def understand_bug(
        self,
        bug_title: str,
        bug_description: str,
        steps_to_reproduce: str,
        actual_result: str,
        expected_result: str,
        error_logs: str,
        log_errors: str,
        user_context: str,
    ) -> dict:
        """Phase 1: Understand the bug before generating fixes."""
        prompt = BUG_UNDERSTANDING_PROMPT.format(
            bug_title=bug_title,
            bug_description=bug_description,
            steps_to_reproduce=steps_to_reproduce or "Not provided",
            actual_result=actual_result or "Not provided",
            expected_result=expected_result or "Not provided",
            error_logs=error_logs or "No error logs provided",
            log_errors=log_errors or "No extracted log errors",
            user_context=user_context or "No additional context provided",
        )

        try:
            result = await self.call_ai(SYSTEM_PROMPT, prompt)
            return json.loads(result)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse bug understanding response: {e}")
            return {
                "summary": "Could not parse AI response",
                "category": "unknown",
                "severity_assessment": "Unknown",
                "suspected_components": [],
                "key_error_signatures": [],
                "questions_for_user": [],
                "investigation_plan": "Manual investigation needed",
            }
        except Exception as e:
            logger.error(f"Bug understanding failed: {e}")
            return {"error": str(e)}


ai_service = AIService()
