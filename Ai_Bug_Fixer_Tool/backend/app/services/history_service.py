import json
import logging
from datetime import datetime
from typing import Optional
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.history import AnalysisHistoryDB, HistoryEntry, HistoryListResponse
from app.models.analysis import AnalysisResult

logger = logging.getLogger(__name__)


class HistoryService:
    async def save_analysis(self, db: AsyncSession, result: AnalysisResult) -> str:
        """Save a completed analysis to history."""
        entry = AnalysisHistoryDB(
            id=result.analysis_id,
            bug_id=result.bug_id,
            bug_title=result.bug_summary,
            status=result.status.value,
            source_mode=result.source_mode,
            source_path=result.source_path,
            root_cause_summary=result.root_cause.description if result.root_cause else None,
            fixes_count=len(result.suggested_fixes),
            best_fix_confidence=max((f.confidence for f in result.suggested_fixes), default=None),
            files_analyzed=result.files_analyzed,
            duration_seconds=result.duration_seconds,
            full_result_json=result.model_dump_json(),
            created_at=datetime.utcnow(),
        )
        db.add(entry)
        await db.commit()
        return entry.id

    async def get_history(
        self, db: AsyncSession, skip: int = 0, limit: int = 20, bug_id: Optional[str] = None
    ) -> HistoryListResponse:
        """Get paginated analysis history."""
        query = select(AnalysisHistoryDB).order_by(desc(AnalysisHistoryDB.created_at))

        if bug_id:
            query = query.filter(AnalysisHistoryDB.bug_id == bug_id)

        # Count
        from sqlalchemy import func
        count_query = select(func.count()).select_from(AnalysisHistoryDB)
        if bug_id:
            count_query = count_query.filter(AnalysisHistoryDB.bug_id == bug_id)
        count_result = await db.execute(count_query)
        total = count_result.scalar() or 0

        # Fetch page
        query = query.offset(skip).limit(limit)
        result = await db.execute(query)
        rows = result.scalars().all()

        items = [
            HistoryEntry(
                id=row.id,
                bug_id=row.bug_id,
                bug_title=row.bug_title,
                status=row.status,
                source_mode=row.source_mode,
                source_path=row.source_path,
                root_cause_summary=row.root_cause_summary,
                fixes_count=row.fixes_count,
                best_fix_confidence=row.best_fix_confidence,
                files_analyzed=row.files_analyzed,
                duration_seconds=row.duration_seconds,
                created_at=row.created_at.isoformat() if row.created_at else "",
            )
            for row in rows
        ]

        return HistoryListResponse(total=total, items=items)

    async def get_analysis_detail(self, db: AsyncSession, analysis_id: str) -> Optional[AnalysisResult]:
        """Get full analysis result by ID."""
        query = select(AnalysisHistoryDB).filter(AnalysisHistoryDB.id == analysis_id)
        result = await db.execute(query)
        row = result.scalar_one_or_none()

        if row and row.full_result_json:
            return AnalysisResult.model_validate_json(row.full_result_json)
        return None

    async def delete_analysis(self, db: AsyncSession, analysis_id: str) -> bool:
        """Delete an analysis from history."""
        query = select(AnalysisHistoryDB).filter(AnalysisHistoryDB.id == analysis_id)
        result = await db.execute(query)
        row = result.scalar_one_or_none()

        if row:
            await db.delete(row)
            await db.commit()
            return True
        return False

    async def clear_history(self, db: AsyncSession) -> int:
        """Clear all history. Returns number of deleted records."""
        from sqlalchemy import delete as sql_delete
        result = await db.execute(sql_delete(AnalysisHistoryDB))
        await db.commit()
        return result.rowcount


history_service = HistoryService()
