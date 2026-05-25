from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from enum import Enum


class AnalysisStatus(str, Enum):
    PENDING = "pending"
    ANALYZING = "analyzing"
    UNDERSTANDING = "understanding"
    AWAITING_INPUT = "awaiting_input"
    FIXING = "fixing"
    COMPLETED = "completed"
    FAILED = "failed"


class CodeFix(BaseModel):
    fix_id: int
    title: str
    description: str
    confidence: float = Field(..., ge=0.0, le=1.0, description="Confidence score 0-1")
    file_path: str
    original_code: str
    fixed_code: str
    explanation: str
    risk_level: str = "low"  # low | medium | high
    diff_preview: Optional[str] = None


class RootCause(BaseModel):
    file_path: str
    line_range: Optional[str] = None
    description: str
    evidence: str
    related_files: list[str] = []


class LogErrorEntry(BaseModel):
    line_number: int
    line: str
    context: str


class LogAnalysis(BaseModel):
    source: str = ""  # "url" | "local" | "jira"
    filename: str = ""
    total_lines: int = 0
    error_count: int = 0
    error_types: dict[str, int] = {}
    top_errors: list[LogErrorEntry] = []
    file_references: list[dict] = []


class BugUnderstanding(BaseModel):
    """AI's interpretation of the bug before generating fixes."""
    summary: str = ""
    category: str = ""  # e.g. "crash", "logic error", "build failure", "UI issue"
    severity_assessment: str = ""
    suspected_components: list[str] = []
    key_error_signatures: list[str] = []
    questions_for_user: list[str] = []  # optional questions AI wants to ask
    investigation_plan: str = ""


class UserContext(BaseModel):
    """Optional additional context from the user to improve fix quality."""
    recent_changes: Optional[str] = None        # what changed recently
    environment_info: Optional[str] = None      # HW/SW environment
    workaround_known: Optional[str] = None      # any known workaround
    additional_notes: Optional[str] = None      # free text
    confirmed_components: Optional[list[str]] = None  # user confirmed which components

    # New precision fields
    suspected_files: Optional[str] = None       # user hints: "look in certmgr.c or cert_timer.h"
    old_value: Optional[str] = None             # for value-change bugs: "the current value is 43200"
    new_value: Optional[str] = None             # for value-change bugs: "it should be 3600"
    fix_approach: Optional[str] = None          # user's hypothesis: "I think it's a #define in the timer header"
    related_tickets: Optional[str] = None       # e.g. "similar to PROJ-999 which was fixed by changing X"
    affected_platform: Optional[str] = None     # e.g. "XiOne", "XCam3", "all RDK-C devices"
    reproduction_frequency: Optional[str] = None  # "always", "intermittent", "only on cold boot"
    tested_fix: Optional[str] = None            # if user already tried a fix: "I tried changing X but it didn't work"
    log_snippet: Optional[str] = None           # raw log lines with timestamps pasted by user
    expected_log_line: Optional[str] = None     # what the log should say when working correctly
    error_log_line: Optional[str] = None        # the exact error line from the log showing the failure
    actual_log_line: Optional[str] = None       # what the log currently shows (current behaviour)

class AnalysisRequest(BaseModel):
    bug_id: str
    source_mode: str = "local"  # local | gerrit | github
    source_path: Optional[str] = None  # local path to source code
    repo_url: Optional[str] = None  # for gerrit/github
    branch: str = "main"
    log_url: Optional[str] = None  # URL to download log file
    log_path: Optional[str] = None  # Local path to log file
    user_context: Optional[UserContext] = None  # optional user inputs for better analysis


class AnalysisResult(BaseModel):
    analysis_id: str
    bug_id: str
    status: AnalysisStatus
    bug_summary: Optional[str] = None
    source_mode: Optional[str] = None
    source_path: Optional[str] = None
    log_analysis: Optional[LogAnalysis] = None
    bug_understanding: Optional[BugUnderstanding] = None
    root_cause: Optional[RootCause] = None
    suggested_fixes: list[CodeFix] = []
    analysis_log: list[str] = []
    files_analyzed: int = 0
    timestamp: str = ""
    duration_seconds: Optional[float] = None
    error_message: Optional[str] = None


class JiraBatchItem(BaseModel):
    """One ticket: classification result + full analysis result."""
    issue_key: str
    assigned_component: Optional[str] = None
    github_repo: Optional[str] = None
    github_url: Optional[str] = None
    analysis: Optional[AnalysisResult] = None
    analysis_error: Optional[str] = None


class JiraBatchRequest(BaseModel):
    """Request body for Jira filter batch analysis."""
    filter_id: str = Field(..., description="Jira filter ID to analyse")


class JiraBatchResult(BaseModel):
    """Result of running the Jira filter batch analysis."""
    filter_id: str
    total_tickets: int = 0
    items: list[JiraBatchItem] = []


class RepoLookupRequest(BaseModel):
    """Request body for repo lookup by ticket ID."""
    bug_id: str = Field(..., description="Jira issue key (e.g. RDKB-64230)")


class RepoLookupResult(BaseModel):
    """Result of repo lookup for a single ticket."""
    issue_key: str
    summary: Optional[str] = None
    assigned_component: Optional[str] = None
    github_repo: Optional[str] = None
    github_url: Optional[str] = None
    all_predictions: list[dict] = []
    error: Optional[str] = None


class FilterRepoLookupRequest(BaseModel):
    """Request body for repo lookup by Jira filter ID."""
    filter_id: str = Field(..., description="Jira filter ID")


class FilterRepoLookupResult(BaseModel):
    """Result of repo lookup for all tickets in a Jira filter."""
    filter_id: str
    total_tickets: int = 0
    items: list[RepoLookupResult] = []
