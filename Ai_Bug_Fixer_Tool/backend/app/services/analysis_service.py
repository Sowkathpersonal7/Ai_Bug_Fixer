import logging
import time
import uuid
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.bug import BugDetails
from app.models.analysis import (
    AnalysisRequest, AnalysisResult, AnalysisStatus,
    CodeFix, RootCause, LogAnalysis, LogErrorEntry, BugUnderstanding,
)
from app.services.jira_service import jira_service
from app.services.ai_service import ai_service
from app.services.source_service import source_service
from app.services.log_service import log_service
from app.services.history_service import history_service
from app.utils.file_utils import scan_source_tree, read_file_content, search_files_by_keyword
from app.utils.parser import extract_error_signatures, extract_keywords_from_bug, detect_bug_type

logger = logging.getLogger(__name__)


class AnalysisService:
    """Orchestrates the full bug analysis pipeline."""

    async def run_analysis(self, request: AnalysisRequest, db: AsyncSession) -> AnalysisResult:
        analysis_id = str(uuid.uuid4())
        start_time = time.time()
        log_entries = []

        result = AnalysisResult(
            analysis_id=analysis_id,
            bug_id=request.bug_id,
            status=AnalysisStatus.ANALYZING,
            timestamp=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        )

        source_path = None
        is_temp = False

        try:
            # Step 1: Fetch bug details from Jira
            log_entries.append("Fetching bug details from Jira...")
            bug = jira_service.fetch_bug(request.bug_id)
            result.bug_summary = bug.title
            log_entries.append(f"Bug found: {bug.title}")
            log_entries.append(f"Status: {bug.status} | Priority: {bug.priority}")

            # Step 2: Download/parse logs if provided
            log_content = ""
            log_errors_text = ""
            if request.log_url or request.log_path:
                log_entries.append("📋 Processing log file...")
                try:
                    if request.log_url:
                        content, filename = await log_service.download_log(request.log_url)
                        log_entries.append(f"Downloaded log: {filename} ({len(content.splitlines())} lines)")
                    else:
                        content, filename = log_service.read_local_log(request.log_path)
                        log_entries.append(f"Read local log: {filename} ({len(content.splitlines())} lines)")

                    log_content = content
                    log_summary = log_service.get_error_summary(content)

                    result.log_analysis = LogAnalysis(
                        source="url" if request.log_url else "local",
                        filename=filename,
                        total_lines=log_summary["total_lines"],
                        error_count=log_summary["error_count"],
                        error_types=log_summary["error_types"],
                        top_errors=[LogErrorEntry(**e) for e in log_summary["top_errors"]],
                        file_references=log_summary["file_references"],
                    )
                    log_errors_text = log_summary["raw_errors_text"]
                    log_entries.append(f"Found {log_summary['error_count']} error lines in log")
                    if log_summary["file_references"]:
                        log_entries.append(f"Found {len(log_summary['file_references'])} file:line references in crash/error traces")

                    # Append log errors to bug's error_logs for AI context
                    if log_errors_text and not bug.error_logs:
                        bug.error_logs = log_errors_text
                    elif log_errors_text:
                        bug.error_logs = (bug.error_logs or "") + "\n\n--- From Log File ---\n" + log_errors_text

                except Exception as e:
                    log_entries.append(f"⚠️ Log processing failed: {str(e)}")

            # Step 3: Bug Understanding Phase (AI interprets the bug)
            log_entries.append("🧠 AI analyzing bug to understand the issue...")
            result.status = AnalysisStatus.UNDERSTANDING

            user_context_str = ""
            if request.user_context:
                uc = request.user_context
                parts = []
                if uc.recent_changes:
                    parts.append(f"Recent changes: {uc.recent_changes}")
                if uc.environment_info:
                    parts.append(f"Environment/Platform: {uc.environment_info}")
                if uc.affected_platform:
                    parts.append(f"Affected platform: {uc.affected_platform}")
                if uc.reproduction_frequency:
                    parts.append(f"Reproduction frequency: {uc.reproduction_frequency}")
                if uc.workaround_known:
                    parts.append(f"Known workaround: {uc.workaround_known}")
                if uc.tested_fix:
                    parts.append(f"Already tried (did NOT work): {uc.tested_fix}")
                if uc.fix_approach:
                    parts.append(f"User's hypothesis / suspected fix: {uc.fix_approach}")
                if uc.suspected_files:
                    parts.append(f"Suspected files (user hint): {uc.suspected_files}")
                if uc.old_value:
                    parts.append(f"Current/old value (user confirmed): {uc.old_value}")
                if uc.new_value:
                    parts.append(f"Target/new value (user confirmed): {uc.new_value}")
                if uc.related_tickets:
                    parts.append(f"Related tickets / prior fixes: {uc.related_tickets}")
                if uc.additional_notes:
                    parts.append(f"Additional notes: {uc.additional_notes}")
                if uc.log_snippet:
                    parts.append(f"Log snippet (with timestamps, pasted by user):\n{uc.log_snippet}")
                if uc.error_log_line:
                    parts.append(f"Error log line (exact failure line from device log): {uc.error_log_line}")
                if uc.actual_log_line:
                    parts.append(f"Actual log line (current observed behaviour): {uc.actual_log_line}")
                if uc.expected_log_line:
                    parts.append(f"Expected log line (what it should say when working): {uc.expected_log_line}")
                user_context_str = "\n".join(parts)

            understanding = await ai_service.understand_bug(
                bug_title=bug.title,
                bug_description=bug.description,
                steps_to_reproduce=bug.steps_to_reproduce or "",
                actual_result=bug.actual_result or "",
                expected_result=bug.expected_result or "",
                error_logs=bug.error_logs or "",
                log_errors=log_errors_text,
                user_context=user_context_str,
            )

            if "error" not in understanding:
                result.bug_understanding = BugUnderstanding(
                    summary=understanding.get("summary", ""),
                    category=understanding.get("category", "unknown"),
                    severity_assessment=understanding.get("severity_assessment", ""),
                    suspected_components=understanding.get("suspected_components", []),
                    key_error_signatures=understanding.get("key_error_signatures", []),
                    questions_for_user=understanding.get("questions_for_user", []),
                    investigation_plan=understanding.get("investigation_plan", ""),
                )
                log_entries.append(f"Bug category: {result.bug_understanding.category}")
                log_entries.append(f"Suspected components: {', '.join(result.bug_understanding.suspected_components)}")
                if result.bug_understanding.questions_for_user:
                    log_entries.append(f"AI has {len(result.bug_understanding.questions_for_user)} optional questions for better analysis")
            else:
                log_entries.append(f"Bug understanding error: {understanding['error']}")

            # Step 4: Resolve source code path
            log_entries.append(f"Resolving source code ({request.source_mode} mode)...")
            source_path, is_temp = source_service.get_source_path(
                source_mode=request.source_mode,
                source_path=request.source_path,
                repo_url=request.repo_url,
                branch=request.branch,
            )
            result.source_mode = request.source_mode
            result.source_path = request.source_path or source_path
            log_entries.append(f"Source path: {source_path}")

            # Step 5: Scan source tree
            log_entries.append("Scanning source tree...")
            all_files = scan_source_tree(source_path)
            result.files_analyzed = len(all_files)
            log_entries.append(f"Found {len(all_files)} source/config files")

            file_paths = [f["path"] for f in all_files]

            # Step 6: Detect bug type and extract keywords
            bug_type_info = detect_bug_type(bug.title, bug.description)
            bug_type = bug_type_info["bug_type"]
            bug_hint = bug_type_info["hint"]

            # Boost with explicit user context if provided
            uc = request.user_context
            if uc:
                if uc.fix_approach:
                    # Detect if this is feedback from a failed previous analysis
                    is_feedback = any(kw in (uc.fix_approach or "").lower() for kw in
                                      ["wrong", "incorrect", "missed", "not", "didn't", "didn't", "failed", "bad fix"])
                    prefix = "⚠️ USER FEEDBACK ON PREVIOUS WRONG FIX: " if is_feedback else "USER HYPOTHESIS: "
                    bug_hint = f"{prefix}{uc.fix_approach}\n" + bug_hint
                if uc.old_value and uc.new_value:
                    bug_hint += f"\nUSER CONFIRMED: change value FROM '{uc.old_value}' TO '{uc.new_value}'."
                    bug_type = "value_change"
                elif uc.old_value:
                    bug_hint += f"\nUSER CONFIRMED old/current value: '{uc.old_value}' — search for this."
                if uc.tested_fix:
                    bug_hint += f"\nNOTE: User already tried '{uc.tested_fix}' — that did NOT work, do not suggest it."
                if uc.suspected_files:
                    bug_hint += f"\nUSER SUSPECTS these files: {uc.suspected_files}"
                if uc.related_tickets:
                    bug_hint += f"\nRELATED PRIOR FIX: {uc.related_tickets} — look for similar patterns."

            log_entries.append(f"Bug type detected: {bug_type}" + (f" — {bug_hint[:100]}" if bug_hint else ""))

            keyword_matches = []

            # Extract keywords from the bug title and description (now includes time values)
            bug_keywords = extract_keywords_from_bug(bug.title, bug.description)

            # Add user-provided values as high-priority keywords
            if uc:
                if uc.old_value:
                    bug_keywords.insert(0, uc.old_value)
                if uc.new_value:
                    bug_keywords.insert(0, uc.new_value)
                if uc.suspected_files:
                    # Extract individual file/dir names from the hint string
                    import re as _re
                    file_hints = _re.findall(r"[\w\-./]+", uc.suspected_files)
                    bug_keywords = file_hints + bug_keywords

            if bug_keywords:
                log_entries.append(f"Extracted {len(bug_keywords)} keywords from bug: {', '.join(bug_keywords[:8])}...")
                for keyword in bug_keywords:
                    matches = search_files_by_keyword(source_path, keyword)
                    for m in matches:
                        m["keyword"] = keyword
                    keyword_matches.extend(matches)

            # Also search error signatures from logs
            error_signatures = extract_error_signatures(bug.error_logs or "")

            # Also use file references from log analysis
            if result.log_analysis and result.log_analysis.file_references:
                for ref in result.log_analysis.file_references:
                    ref_file = ref.get("file", "")
                    # Find matching files in source tree
                    for f in all_files:
                        if ref_file and (f["path"].endswith(ref_file) or ref_file in f["path"]):
                            keyword_matches.append({"file": f["path"], "line": ref.get("line", 0), "keyword": ref_file, "line_content": ""})

            if error_signatures:
                log_entries.append(f"Found {len(error_signatures)} error signatures in logs")
                for sig in error_signatures[:5]:
                    words = [w for w in sig.split() if len(w) > 3 and w.isalnum()]
                    for word in words[:3]:
                        matches = search_files_by_keyword(source_path, word)
                        for m in matches:
                            m["keyword"] = word
                        keyword_matches.extend(matches)

            if keyword_matches:
                unique_files = set(m["file"] for m in keyword_matches)
                log_entries.append(f"Keyword search found matches in {len(unique_files)} files")

            # Step 7: Use AI to identify relevant files (with keyword context)
            log_entries.append("AI identifying relevant files...")
            result.status = AnalysisStatus.FIXING
            relevant_paths = await ai_service.identify_relevant_files(
                bug_title=bug.title,
                bug_description=bug.description,
                error_logs=bug.error_logs or "",
                file_list=file_paths,
                keyword_matches=keyword_matches,
                bug_type=bug_type,
            )
            log_entries.append(f"AI selected {len(relevant_paths)} relevant files")

            # Add keyword-matched files (PRIORITY — these contain actual bug-relevant terms)
            keyword_files = set(m["file"] for m in keyword_matches)
            for kf in keyword_files:
                if kf not in relevant_paths:
                    relevant_paths.insert(0, kf)

            # Add user-suspected files at the very top (highest priority)
            if uc and uc.suspected_files:
                import re as _re2
                hints = _re2.findall(r"[\w\-./]+", uc.suspected_files)
                for hint in hints:
                    for f in all_files:
                        if hint.lower() in f["path"].lower() and f["path"] not in relevant_paths:
                            relevant_paths.insert(0, f["path"])
                            log_entries.append(f"User-hinted file added: {f['path']}")

            # Step 8: Read relevant file contents
            log_entries.append("Reading relevant source files...")
            source_code = {}
            for rel_path in relevant_paths[:15]:
                for f in all_files:
                    if f["path"] == rel_path:
                        content = read_file_content(f["absolute_path"])
                        if content:
                            source_code[rel_path] = content
                        break

            if not source_code:
                log_entries.append("No specific files identified, reading top source files...")
                for f in all_files[:10]:
                    if f["type"] == "source":
                        content = read_file_content(f["absolute_path"])
                        if content:
                            source_code[f["path"]] = content

            log_entries.append(f"Loaded {len(source_code)} files for AI analysis")

            # Step 9: AI analysis for root cause and fixes
            log_entries.append("🔧 Running AI analysis for root cause and fixes...")
            log_entries.append(f"Bug hint: {bug_hint}" if bug_hint else "No specific bug hint.")
            ai_result = await ai_service.analyze_bug_and_suggest_fixes(
                bug_title=bug.title,
                bug_description=bug.description,
                steps_to_reproduce=bug.steps_to_reproduce or "",
                actual_result=bug.actual_result or "",
                expected_result=bug.expected_result or "",
                error_logs=bug.error_logs or "",
                source_code=source_code,
                bug_type=bug_type,
                bug_hint=bug_hint,
            )

            if "error" in ai_result:
                log_entries.append(f"AI analysis error: {ai_result['error']}")
                result.status = AnalysisStatus.FAILED
                result.error_message = ai_result["error"]
            else:
                # Parse root cause
                if "root_cause" in ai_result:
                    rc = ai_result["root_cause"]
                    result.root_cause = RootCause(
                        file_path=rc.get("file_path", "unknown"),
                        line_range=rc.get("line_range"),
                        description=rc.get("description", ""),
                        evidence=rc.get("evidence", ""),
                        related_files=rc.get("related_files", []),
                    )
                    log_entries.append(f"Root cause: {result.root_cause.file_path}")

                # Parse fixes — expect up to 3, normalise fix_id and titles
                if "fixes" in ai_result:
                    fix_labels = ["Primary", "Alternative", "Defensive"]
                    fixes_raw = ai_result["fixes"][:3]  # cap at 3
                    for idx, fix_data in enumerate(fixes_raw):
                        # Ensure fix_id is sequential 1/2/3
                        fid = idx + 1
                        # Ensure title has the right prefix if AI omitted it
                        raw_title = fix_data.get("title", f"Fix #{fid}")
                        if not any(lbl in raw_title for lbl in fix_labels):
                            raw_title = f"{fix_labels[idx]} fix — {raw_title}"
                        fix = CodeFix(
                            fix_id=fid,
                            title=raw_title,
                            description=fix_data.get("description", ""),
                            confidence=min(max(float(fix_data.get("confidence", 0.5)), 0.0), 1.0),
                            file_path=fix_data.get("file_path", "unknown"),
                            original_code=fix_data.get("original_code", ""),
                            fixed_code=fix_data.get("fixed_code", ""),
                            explanation=fix_data.get("explanation", ""),
                            risk_level=fix_data.get("risk_level", "medium"),
                            diff_preview=fix_data.get("diff_preview"),
                        )
                        result.suggested_fixes.append(fix)

                    log_entries.append(f"Generated {len(result.suggested_fixes)} fix suggestions (primary + alternatives)")

                result.status = AnalysisStatus.COMPLETED

        except Exception as e:
            logger.exception(f"Analysis failed for {request.bug_id}")
            log_entries.append(f"FAILED: {str(e)}")
            result.status = AnalysisStatus.FAILED
            result.error_message = str(e)

        finally:
            # Cleanup temp directory
            if is_temp and source_path:
                source_service.cleanup_temp(source_path)

            duration = time.time() - start_time
            result.duration_seconds = round(duration, 2)
            result.analysis_log = log_entries
            log_entries.append(f"Analysis completed in {result.duration_seconds}s")

            # Save to history
            try:
                await history_service.save_analysis(db, result)
            except Exception as e:
                logger.error(f"Failed to save analysis history: {e}")

        return result


analysis_service = AnalysisService()
