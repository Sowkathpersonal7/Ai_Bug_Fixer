"""Service for downloading, parsing, and analyzing log files."""
import logging
import os
import re
import tempfile
from typing import Optional
from pathlib import Path

import httpx

logger = logging.getLogger(__name__)

# Common log error patterns for C/C++ embedded systems
ERROR_PATTERNS = [
    re.compile(r"(?:ERROR|FATAL|CRITICAL|SEGFAULT|SIGSEGV|SIGABRT|ASSERT)[\s:]+(.+)", re.IGNORECASE),
    re.compile(r"(?:core dumped|segmentation fault|bus error|stack smashing)", re.IGNORECASE),
    re.compile(r"(?:null pointer|nullptr|NULL dereference)", re.IGNORECASE),
    re.compile(r"(\S+\.(?:c|cpp|h|hpp|cc)):(\d+)", re.IGNORECASE),  # file:line patterns
    re.compile(r"(?:at|in)\s+(\S+)\s*\(([^)]*\.(?:c|cpp|h|hpp|cc):\d+)\)", re.IGNORECASE),  # stack traces
    re.compile(r"#\d+\s+\S+\s+in\s+(\S+)\s+at\s+(\S+:\d+)", re.IGNORECASE),  # gdb backtrace
    re.compile(r"(?:undefined reference|unresolved symbol|linkage error)", re.IGNORECASE),
    re.compile(r"(?:memory leak|buffer overflow|heap corruption|double free)", re.IGNORECASE),
    re.compile(r"(?:timeout|deadlock|race condition|mutex)", re.IGNORECASE),
]

# Patterns for extracting file:line references
FILE_LINE_PATTERN = re.compile(r"(\S+\.(?:c|cpp|h|hpp|cc|sh)):(\d+)")


class LogService:
    """Handles log file download, parsing, and error extraction."""

    async def download_log(self, log_url: str) -> tuple[str, str]:
        """Download a log file from URL. Returns (content, filename)."""
        try:
            async with httpx.AsyncClient(timeout=60.0, follow_redirects=True) as client:
                response = await client.get(log_url)
                response.raise_for_status()
                content = response.text
                # Extract filename from URL
                filename = log_url.split("/")[-1].split("?")[0] or "downloaded.log"
                return content, filename
        except Exception as e:
            logger.error(f"Failed to download log from {log_url}: {e}")
            raise ValueError(f"Failed to download log: {str(e)}")

    def read_local_log(self, log_path: str) -> tuple[str, str]:
        """Read a log file from local path. Returns (content, filename)."""
        path = Path(log_path)
        if not path.exists():
            raise ValueError(f"Log file not found: {log_path}")
        if not path.is_file():
            raise ValueError(f"Not a file: {log_path}")
        if path.stat().st_size > 50 * 1024 * 1024:  # 50MB limit
            raise ValueError("Log file too large (>50MB)")
        content = path.read_text(errors="replace")
        return content, path.name

    def extract_error_lines(self, log_content: str) -> list[dict]:
        """Extract error lines and their context from log content."""
        lines = log_content.splitlines()
        errors = []
        seen = set()

        for i, line in enumerate(lines):
            for pattern in ERROR_PATTERNS:
                if pattern.search(line):
                    # Get context: 2 lines before, 2 lines after
                    start = max(0, i - 2)
                    end = min(len(lines), i + 3)
                    context = "\n".join(lines[start:end])

                    # Deduplicate by line content
                    if line.strip() not in seen:
                        seen.add(line.strip())
                        errors.append({
                            "line_number": i + 1,
                            "line": line.strip(),
                            "context": context,
                            "pattern_matched": pattern.pattern[:50],
                        })
                    break  # Only match first pattern per line

        return errors[:50]  # Limit to top 50 errors

    def extract_file_references(self, log_content: str) -> list[dict]:
        """Extract file:line references from logs (crash traces, error messages)."""
        references = []
        seen = set()

        for match in FILE_LINE_PATTERN.finditer(log_content):
            filepath = match.group(1)
            line_num = int(match.group(2))
            key = f"{filepath}:{line_num}"
            if key not in seen:
                seen.add(key)
                references.append({
                    "file": filepath,
                    "line": line_num,
                    "context": log_content[max(0, match.start()-80):match.end()+80],
                })

        return references[:30]

    def get_error_summary(self, log_content: str) -> dict:
        """Get a structured summary of errors in the log."""
        error_lines = self.extract_error_lines(log_content)
        file_refs = self.extract_file_references(log_content)

        # Count error types
        error_types = {}
        for err in error_lines:
            # Classify error
            line_lower = err["line"].lower()
            if any(x in line_lower for x in ["segfault", "sigsegv", "segmentation"]):
                etype = "Segmentation Fault"
            elif any(x in line_lower for x in ["null", "nullptr"]):
                etype = "Null Pointer"
            elif any(x in line_lower for x in ["memory", "leak", "heap"]):
                etype = "Memory Error"
            elif any(x in line_lower for x in ["timeout", "deadlock"]):
                etype = "Timeout/Deadlock"
            elif any(x in line_lower for x in ["assert", "fatal"]):
                etype = "Assertion/Fatal"
            else:
                etype = "General Error"
            error_types[etype] = error_types.get(etype, 0) + 1

        return {
            "total_lines": len(log_content.splitlines()),
            "error_count": len(error_lines),
            "error_types": error_types,
            "file_references": file_refs,
            "top_errors": error_lines[:10],
            "raw_errors_text": "\n".join(e["line"] for e in error_lines[:20]),
        }


log_service = LogService()
