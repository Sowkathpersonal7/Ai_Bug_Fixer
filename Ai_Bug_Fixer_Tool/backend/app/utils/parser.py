import re
from typing import Optional


def _strip_jira_markup(text: str) -> str:
    """Remove Jira wiki markup and Atlassian Document Format noise."""
    if not text:
        return text
    # Remove {code} / {noformat} block markers
    text = re.sub(r"\{(?:code|noformat)(?::[^}]*)?\}", "", text)
    # Remove {color} tags
    text = re.sub(r"\{color(?::[^}]*)?\}", "", text)
    # Remove panel macros
    text = re.sub(r"\{panel(?::[^}]*)?\}", "", text)
    # Convert Jira headings h1. h2. etc to plain text
    text = re.sub(r"^h\d\.\s*", "", text, flags=re.MULTILINE)
    # Convert *bold* and _italic_ but keep content
    text = re.sub(r"\*([^*]+)\*", r"\1", text)
    text = re.sub(r"_([^_]+)_", r"\1", text)
    # Remove [~username] mentions
    text = re.sub(r"\[~[^\]]+\]", "", text)
    # Convert [link|url] to url
    text = re.sub(r"\[([^|]+)\|([^\]]+)\]", r"\2", text)
    text = re.sub(r"\[([^\]]+)\]", r"\1", text)
    return text.strip()


def parse_bug_description(description: str) -> dict:
    """Parse structured fields from a Jira bug description.

    Handles both clean markdown-style and Jira wiki markup descriptions.
    If structured parsing fails, falls back to using the full description.
    """
    result = {
        "steps_to_reproduce": None,
        "actual_result": None,
        "expected_result": None,
        "error_logs": None,
    }

    if not description:
        return result

    # Clean up Jira wiki markup
    cleaned = _strip_jira_markup(description)

    # Section header patterns — flexible enough for varied Jira formats
    section_headers = [
        (r"(?:steps?\s+to\s+repro(?:duce)?|reproduction\s+steps?|how\s+to\s+reproduce|strs?|preconditions?\s*(?:and|&)\s*steps?)", "steps_to_reproduce"),
        (r"(?:actual\s+(?:result|behavior|outcome|output)|observed\s+(?:result|behavior)|what\s+happens)", "actual_result"),
        (r"(?:expected\s+(?:result|behavior|outcome|output)|desired\s+(?:result|behavior)|what\s+should\s+happen)", "expected_result"),
        (r"(?:error\s*(?:log|trace|output|message)s?|stack\s*trace|crash\s*(?:log|dump)|console\s*(?:log|output)|log\s*(?:output|snippet)s?|debug\s*logs?)", "error_logs"),
    ]

    # Build a list of (position, field_name, header_end) from the description
    found_sections = []
    for pattern, field_name in section_headers:
        for m in re.finditer(
            rf"(?:^|\n)\s*(?:\*\*|h\d\.\s*)?(?:{pattern})\s*(?:\*\*)?\s*[:\-—]?\s*",
            cleaned,
            re.IGNORECASE,
        ):
            found_sections.append((m.end(), field_name))

    # Sort by position in text
    found_sections.sort(key=lambda x: x[0])

    # Extract content between sections
    for i, (start, field_name) in enumerate(found_sections):
        if i + 1 < len(found_sections):
            end = found_sections[i + 1][0]
            # Find the start of the next header line to avoid cutting into it
            header_line_start = cleaned.rfind("\n", 0, end)
            if header_line_start > start:
                end = header_line_start
        else:
            end = len(cleaned)
        content = cleaned[start:end].strip()
        if content and result[field_name] is None:
            result[field_name] = content

    return result


def extract_keywords_from_bug(title: str, description: str) -> list[str]:
    """Extract meaningful keywords from the bug title and description for searching source code.

    Returns keywords that are likely to appear in source code: function names,
    file names, config keys, variable names, error strings, etc.
    """
    text = f"{title} {description or ''}"
    text = _strip_jira_markup(text)

    keywords = set()

    # Extract file-like references (foo.c, bar.properties, script.sh)
    file_refs = re.findall(r"[\w\-./]+\.(?:c|h|cpp|cc|sh|conf|cfg|properties|xml|json|yaml|yml|mk|ini|txt|py)", text, re.IGNORECASE)
    for f in file_refs:
        # Add both the full filename and the stem
        keywords.add(f.split("/")[-1])
        stem = f.split("/")[-1].rsplit(".", 1)[0]
        if len(stem) > 2:
            keywords.add(stem)

    # Extract URL-like patterns (they often appear in config bugs)
    urls = re.findall(r"https?://[^\s,;\"'<>\]]+", text)
    for url in urls:
        # Extract domain/path parts that might appear in source
        parts = url.replace("https://", "").replace("http://", "").split("/")
        for p in parts:
            p = p.strip(".,;:()[]")
            if len(p) > 3:
                keywords.add(p)

    # Extract ALLCAPS or camelCase identifiers (likely variable/function/macro names)
    identifiers = re.findall(r"\b[A-Z][A-Z0-9_]{2,}\b", text)  # MACRO_NAMES
    keywords.update(identifiers)

    identifiers = re.findall(r"\b[a-z]+[A-Z][a-zA-Z0-9]*\b", text)  # camelCase
    keywords.update(identifiers)

    identifiers = re.findall(r"\b[a-z]+_[a-z_]+\b", text)  # snake_case (3+ chars)
    keywords.update(i for i in identifiers if len(i) > 4)

    # Extract quoted strings (often exact values/keys)
    quoted = re.findall(r'"([^"]{3,60})"', text)
    keywords.update(quoted)
    quoted = re.findall(r"'([^']{3,60})'", text)
    keywords.update(quoted)

    # Extract plain numeric values that might be constants in code (e.g. 3600, 43200, 12, 86400)
    numbers = re.findall(r"\b(\d{2,})\b", text)
    keywords.update(n for n in numbers if int(n) > 9)  # skip 1-9 (too generic)

    # Extract time expressions and convert to their likely code values (seconds)
    # e.g. "12 hours" → adds "43200", "1 hour" → "3600", "30 minutes" → "1800"
    time_patterns = [
        (r"(\d+)\s*(?:hrs?|hours?)", 3600),
        (r"(\d+)\s*(?:mins?|minutes?)", 60),
        (r"(\d+)\s*(?:secs?|seconds?)", 1),
        (r"(\d+)\s*days?", 86400),
    ]
    for pattern, multiplier in time_patterns:
        for m in re.finditer(pattern, text, re.IGNORECASE):
            val = int(m.group(1))
            seconds = val * multiplier
            keywords.add(str(seconds))
            keywords.add(str(val))  # also add the raw number

    # Remove noise words
    noise = {
        "the", "and", "for", "with", "from", "that", "this", "have", "will", "should",
        "when", "where", "what", "which", "been", "being", "were", "are", "not", "but",
        "about", "also", "into", "other", "some", "could", "would", "their", "there",
        "https", "http", "com", "net", "org", "JIRA", "Bug", "Issue", "Ticket",
    }
    keywords = {k for k in keywords if k not in noise and len(k) > 2}

    return list(keywords)[:50]


def detect_bug_type(title: str, description: str) -> dict:
    """Detect the type of fix needed from the bug description.

    Returns a dict with:
      - bug_type: 'value_change' | 'config_change' | 'logic_fix' | 'performance' | 'crash'
      - old_value: the value that needs to change (if detected)
      - new_value: what it should change to (if detected)
      - hint: human-readable hint for the AI about what to look for
    """
    text = f"{title} {description or ''}"
    text_lower = text.lower()

    result = {"bug_type": "logic_fix", "old_value": None, "new_value": None, "hint": ""}

    # Detect value/constant change bugs
    change_patterns = [
        r"(?:change|update|modify|fix|reduce|increase|optimize|set)\s+.{0,60}?\s+from\s+(.{1,40}?)\s+to\s+(.{1,40}?)(?:\.|,|\n|$)",
        r"from\s+(.{1,40}?)\s+to\s+(.{1,40}?)\s+(?:should|needs?|must|has to)",
        r"should\s+be\s+(.{1,40}?)\s+instead\s+of\s+(.{1,40}?)(?:\.|,|\n|$)",
    ]
    for pat in change_patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            result["old_value"] = m.group(1).strip()
            result["new_value"] = m.group(2).strip()
            result["bug_type"] = "value_change"
            break

    # Detect time/interval change bugs specifically
    time_change = re.search(
        r"(\d+)\s*(?:hrs?|hours?|mins?|minutes?|secs?|seconds?).{0,40}?(\d+)\s*(?:hrs?|hours?|mins?|minutes?|secs?|seconds?)",
        text, re.IGNORECASE
    )
    if time_change:
        result["bug_type"] = "value_change"
        if not result["old_value"]:
            result["old_value"] = time_change.group(0).split()[0] + " " + time_change.group(0).split()[1]

    # Detect timing/interval keywords
    timing_keywords = ["interval", "timeout", "timer", "period", "renewal", "expir", "schedule",
                       "cron", "counter", "retry", "frequency", "rate", "delay", "sleep", "wait"]
    if any(kw in text_lower for kw in timing_keywords):
        if result["bug_type"] == "logic_fix":
            result["bug_type"] = "value_change"
        result["hint"] = (
            "This bug is about a timer/interval value. Search for: #define macros, const variables, "
            "integer literals representing seconds/minutes/hours, timer configuration in .conf or .properties files."
        )

    # Detect config/URL change bugs
    config_keywords = ["url", "endpoint", "hostname", "ip address", "port", "config", "property",
                       "environment", "setting", "parameter"]
    if any(kw in text_lower for kw in config_keywords) and result["bug_type"] == "logic_fix":
        result["bug_type"] = "config_change"
        result["hint"] = (
            "This bug is about a configuration value. Search for: .conf, .properties, .yaml, .xml files, "
            "and any #define or const string variables with the relevant value."
        )

    # Detect crash/null pointer bugs
    crash_keywords = ["crash", "segfault", "null pointer", "core dump", "abort", "assert", "exception"]
    if any(kw in text_lower for kw in crash_keywords):
        result["bug_type"] = "crash"
        result["hint"] = "This is a crash bug. Look for null pointer dereferences, array bounds, use-after-free."

    # Build hint for value_change if not already set
    if result["bug_type"] == "value_change" and not result["hint"]:
        old = result["old_value"] or "?"
        new = result["new_value"] or "?"
        result["hint"] = (
            f"This is a VALUE CHANGE bug. The fix is to find and change a specific constant/variable "
            f"from '{old}' to '{new}'. Look for: #define macros, const variables, integer/string literals, "
            f".conf/.properties file entries. Do NOT suggest logic changes — just find the value and change it."
        )

    return result


def extract_timestamps_from_logs(log_text: str) -> list[dict]:
    """Extract timestamps and associated log lines from error logs."""
    if not log_text:
        return []

    timestamp_patterns = [
        r"(\d{4}-\d{2}-\d{2}[\sT]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\s*(.*)",
        r"(\[\d{2}/\w{3}/\d{4}:\d{2}:\d{2}:\d{2}\s[+-]\d{4}\])\s*(.*)",
        r"(\w{3}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s*(.*)",
    ]

    entries = []
    for line in log_text.split("\n"):
        line = line.strip()
        if not line:
            continue
        for pattern in timestamp_patterns:
            match = re.match(pattern, line)
            if match:
                entries.append({
                    "timestamp": match.group(1),
                    "message": match.group(2),
                })
                break

    return entries


def extract_error_signatures(log_text: str) -> list[str]:
    """Extract unique error signatures from logs (segfault, assert, null ptr, etc.)."""
    if not log_text:
        return []

    error_patterns = [
        r"(segmentation fault.*)",
        r"(SIGSEGV.*)",
        r"(SIGABRT.*)",
        r"(assertion.*failed.*)",
        r"(null\s*pointer.*)",
        r"(buffer\s*overflow.*)",
        r"(stack\s*overflow.*)",
        r"(memory\s*leak.*)",
        r"(use[\s-]*after[\s-]*free.*)",
        r"(double[\s-]*free.*)",
        r"(undefined\s*behavior.*)",
        r"(core\s*dumped.*)",
        r"(fatal\s*error.*)",
        r"(panic:.*)",
        r"(ERROR:.*)",
        r"(FATAL:.*)",
    ]

    signatures = set()
    for line in log_text.split("\n"):
        for pattern in error_patterns:
            match = re.search(pattern, line, re.IGNORECASE)
            if match:
                signatures.add(match.group(1).strip()[:200])

    return list(signatures)
