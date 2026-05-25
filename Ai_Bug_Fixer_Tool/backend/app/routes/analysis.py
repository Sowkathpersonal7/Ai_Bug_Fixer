from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
import asyncio

from app.database import get_db
from app.models.analysis import AnalysisRequest, AnalysisResult, JiraBatchItem, JiraBatchRequest, JiraBatchResult, RepoLookupRequest, RepoLookupResult, FilterRepoLookupRequest, FilterRepoLookupResult
from app.services.analysis_service import analysis_service
from app.services.history_service import history_service
from app.services.jira_service import jira_service
from app.services.jira_classifier_service import jira_classifier_service

router = APIRouter(prefix="/api/analysis", tags=["analysis"])


@router.post("/run", response_model=AnalysisResult)
async def run_analysis(request: AnalysisRequest, db: AsyncSession = Depends(get_db)):
    """Run a full bug analysis: fetch bug -> scan source -> AI analyze -> return fixes."""
    try:
        result = await analysis_service.run_analysis(request, db)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")


@router.post("/{analysis_id}/post-jira-comment")
async def post_jira_comment(analysis_id: str, db: AsyncSession = Depends(get_db)):
    """Post the AI analysis summary as a comment on the related Jira ticket."""
    result = await history_service.get_analysis_detail(db, analysis_id)
    if not result:
        raise HTTPException(status_code=404, detail="Analysis not found")
    if result.status.value != "completed":
        raise HTTPException(status_code=422, detail="Can only post comments for completed analyses")
    outcome = jira_service.post_analysis_comment(result.bug_id, result)
    if not outcome.get("success"):
        raise HTTPException(status_code=500, detail=outcome.get("error", "Failed to post Jira comment"))
    return {"success": True, "bug_id": result.bug_id}


@router.post("/jira-batch", response_model=JiraBatchResult)
async def run_jira_batch_analysis(request: JiraBatchRequest, db: AsyncSession = Depends(get_db)):
    """
    Step 1: Classify all tickets from the user-provided Jira filter using AI.
    Step 2: For each ticket, run full bug analysis using the mapped GitHub repo.
    GitHub URL = https://github.com/rdkcentral/{github_repo}
    """
    filter_id = request.filter_id.strip()
    if not filter_id:
        raise HTTPException(status_code=400, detail="filter_id is required")

    try:
        classified = await asyncio.to_thread(jira_classifier_service.classify_filter, filter_id)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Jira classification failed: {str(e)}")

    items: list[JiraBatchItem] = []

    for ticket in classified:
        item = JiraBatchItem(
            issue_key=ticket.issue_key,
            assigned_component=ticket.assigned_component,
            github_repo=ticket.github_repo,
            github_url=ticket.github_url,
        )

        if ticket.github_url:
            request = AnalysisRequest(
                bug_id=ticket.issue_key,
                source_mode="github",
                repo_url=ticket.github_url,
                branch="main",
            )
            try:
                analysis = await analysis_service.run_analysis(request, db)
                item.analysis = analysis
            except Exception as e:
                item.analysis_error = str(e)
        else:
            item.analysis_error = (
                f"No GitHub repo mapping found for component '{ticket.assigned_component}'"
            )

        items.append(item)

    return JiraBatchResult(
        filter_id=filter_id,
        total_tickets=len(items),
        items=items,
    )


@router.post("/repo-lookup", response_model=RepoLookupResult)
async def repo_lookup(request: RepoLookupRequest):
    """
    Classify a single Jira ticket using AI and return the mapped GitHub repo URL.
    Uses the same classification logic as the batch filter analysis.
    """
    bug_id = request.bug_id.strip()
    if not bug_id:
        raise HTTPException(status_code=400, detail="bug_id is required")

    try:
        result = await asyncio.to_thread(jira_classifier_service.classify_single_ticket, bug_id)
        return RepoLookupResult(**result)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Repo lookup failed: {str(e)}")


@router.post("/repo-lookup-filter", response_model=FilterRepoLookupResult)
async def repo_lookup_filter(request: FilterRepoLookupRequest):
    """
    Classify all tickets in a Jira filter and return the mapped GitHub repo URL for each.
    Same classification logic as repo-lookup, but for all tickets in a filter.
    """
    filter_id = request.filter_id.strip()
    if not filter_id:
        raise HTTPException(status_code=400, detail="filter_id is required")

    try:
        items = await asyncio.to_thread(jira_classifier_service.classify_filter_repos, filter_id)
        return FilterRepoLookupResult(
            filter_id=filter_id,
            total_tickets=len(items),
            items=[RepoLookupResult(**item) for item in items],
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Filter repo lookup failed: {str(e)}")
