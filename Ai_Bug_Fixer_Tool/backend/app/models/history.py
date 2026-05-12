from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from sqlalchemy import Column, String, Text, Float, Integer, DateTime
from app.database import Base
import uuid


# SQLAlchemy model for persistence
class AnalysisHistoryDB(Base):
    __tablename__ = "analysis_history"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    bug_id = Column(String, nullable=False, index=True)
    bug_title = Column(String, nullable=True)
    status = Column(String, nullable=False, default="completed")
    source_mode = Column(String, nullable=True)
    source_path = Column(String, nullable=True)
    root_cause_summary = Column(Text, nullable=True)
    fixes_count = Column(Integer, default=0)
    best_fix_confidence = Column(Float, nullable=True)
    files_analyzed = Column(Integer, default=0)
    duration_seconds = Column(Float, nullable=True)
    full_result_json = Column(Text, nullable=True)  # stores full AnalysisResult as JSON
    created_at = Column(DateTime, default=datetime.utcnow)


# Pydantic schemas
class HistoryEntry(BaseModel):
    id: str
    bug_id: str
    bug_title: Optional[str] = None
    status: str
    source_mode: Optional[str] = None
    source_path: Optional[str] = None
    root_cause_summary: Optional[str] = None
    fixes_count: int = 0
    best_fix_confidence: Optional[float] = None
    files_analyzed: int = 0
    duration_seconds: Optional[float] = None
    created_at: str


class HistoryListResponse(BaseModel):
    total: int
    items: list[HistoryEntry]
