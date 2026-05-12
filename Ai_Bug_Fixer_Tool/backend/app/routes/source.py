from fastapi import APIRouter, HTTPException
from app.services.source_service import source_service
from app.core.config_manager import settings

router = APIRouter(prefix="/api/source", tags=["source"])


@router.post("/validate")
async def validate_source_path(payload: dict):
    """Validate a local source directory path."""
    path = payload.get("path", "").strip()
    if not path:
        raise HTTPException(status_code=400, detail="Path is required")
    result = source_service.validate_local_path(path)
    return result


@router.post("/files")
async def list_source_files(payload: dict):
    """List all source files in a directory."""
    path = payload.get("path", "")
    if not path:
        raise HTTPException(status_code=400, detail="Path is required")

    try:
        files = source_service.get_file_list(path)
        return {
            "total": len(files),
            "files": files,
        }
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.post("/file-content")
async def get_file_content(payload: dict):
    """Read content of a specific file."""
    path = payload.get("path", "")
    if not path:
        raise HTTPException(status_code=400, detail="Path is required")

    content = source_service.get_file_content(path)
    if content is None:
        raise HTTPException(status_code=404, detail="File not found or unreadable")

    return {"path": path, "content": content}


@router.post("/test-github")
async def test_github_repo(payload: dict):
    """
    Test whether a GitHub repository URL is accessible.
    Uses git ls-remote — no full clone, fast check.
    """
    repo_url = payload.get("repo_url", "").strip()
    branch = payload.get("branch", "").strip() or None
    github_token = payload.get("github_token", "").strip() or settings.github_token

    if not repo_url:
        raise HTTPException(status_code=400, detail="repo_url is required")

    result = source_service.test_github_repo(repo_url, branch=branch, github_token=github_token or None)
    if not result["accessible"]:
        raise HTTPException(status_code=400, detail=result.get("error", "Repository not accessible"))
    return result


@router.post("/clone-github")
async def clone_github_repo(payload: dict):
    """
    Clone a GitHub repository to a temporary directory and return the local path.
    Useful for validating the repo is cloneable before running analysis.
    """
    repo_url = payload.get("repo_url", "").strip()
    branch = payload.get("branch", "main").strip()
    github_token = payload.get("github_token", "").strip() or settings.github_token

    if not repo_url:
        raise HTTPException(status_code=400, detail="repo_url is required")

    try:
        tmp_path = source_service.clone_github_repo(
            repo_url, branch=branch, github_token=github_token or None
        )
        files = source_service.get_file_list(tmp_path)
        source_count = sum(1 for f in files if f["type"] == "source")
        return {
            "success": True,
            "local_path": tmp_path,
            "total_files": len(files),
            "source_files": source_count,
            "branch": branch,
        }
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=str(e))
