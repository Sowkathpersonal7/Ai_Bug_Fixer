from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class BugRequest(BaseModel):
    bug_id: str = Field(..., description="Jira bug/ticket ID e.g. PROJ-1234")


class BugDetails(BaseModel):
    bug_id: str
    title: str
    description: str
    status: str
    priority: str
    assignee: Optional[str] = None
    reporter: Optional[str] = None
    steps_to_reproduce: Optional[str] = None
    actual_result: Optional[str] = None
    expected_result: Optional[str] = None
    error_logs: Optional[str] = None
    components: list[str] = []
    labels: list[str] = []
    created: Optional[str] = None
    updated: Optional[str] = None
    raw_data: Optional[dict] = None
