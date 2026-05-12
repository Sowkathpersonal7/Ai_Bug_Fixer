from fastapi import APIRouter, HTTPException
from app.models.bug import BugRequest, BugDetails
from app.services.jira_service import jira_service

router = APIRouter(prefix="/api/bugs", tags=["bugs"])


@router.post("/fetch", response_model=BugDetails)
async def fetch_bug(request: BugRequest):
    """Fetch bug details from Jira by bug ID."""
    try:
        bug = jira_service.fetch_bug(request.bug_id)
        return bug
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch bug: {str(e)}")


@router.get("/fetch/{bug_id}", response_model=BugDetails)
async def fetch_bug_by_id(bug_id: str):
    """Fetch bug details by path parameter."""
    try:
        bug = jira_service.fetch_bug(bug_id)
        return bug
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch bug: {str(e)}")
