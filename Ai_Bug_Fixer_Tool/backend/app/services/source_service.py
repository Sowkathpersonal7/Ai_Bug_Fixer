import os
import tempfile
import shutil
import logging
from pathlib import Path
from typing import Optional
import subprocess

from app.config import settings
from app.utils.file_utils import scan_source_tree, read_file_content

logger = logging.getLogger(__name__)


class SourceService:
    """Manages access to source code from local, Gerrit, or GitHub."""

    def validate_local_path(self, path: str) -> dict:
        """Validate that a local path exists and contains source files."""
        p = Path(path.strip())
        if not p.exists():
            return {"valid": False, "error": f"Path does not exist: {path}"}
        if not p.is_dir():
            return {"valid": False, "error": f"Path is not a directory: {path}"}

        files = scan_source_tree(path)
        source_count = sum(1 for f in files if f["type"] == "source")

        if source_count == 0:
            return {"valid": False, "error": "No C/C++/shell source files found in directory"}

        return {
            "valid": True,
            "total_files": len(files),
            "source_files": source_count,
            "config_files": len(files) - source_count,
        }

    def clone_gerrit_repo(self, repo_url: str, branch: str = "master") -> str:
        """Clone a Gerrit repository to a temp directory."""
        tmp_dir = tempfile.mkdtemp(prefix="bugfixer_gerrit_")

        gerrit_url = repo_url
        if settings.gerrit_username and settings.gerrit_password:
            # Insert credentials into URL for HTTP clone
            from urllib.parse import urlparse, urlunparse
            parsed = urlparse(repo_url)
            gerrit_url = urlunparse(parsed._replace(
                netloc=f"{settings.gerrit_username}:{settings.gerrit_password}@{parsed.hostname}"
                + (f":{parsed.port}" if parsed.port else "")
            ))

        try:
            subprocess.run(
                ["git", "clone", "--depth=1", f"--branch={branch}", gerrit_url, tmp_dir],
                check=True, capture_output=True, text=True, timeout=120,
            )
            return tmp_dir
        except subprocess.CalledProcessError as e:
            shutil.rmtree(tmp_dir, ignore_errors=True)
            raise RuntimeError(f"Failed to clone Gerrit repo: {e.stderr}")

    def clone_github_repo(self, repo_url: str, branch: str = "main", github_token: str = None) -> str:
        """Clone a GitHub repository to a temp directory."""
        tmp_dir = tempfile.mkdtemp(prefix="bugfixer_github_")

        token = github_token or settings.github_token
        clone_url = repo_url
        if token and "github.com" in repo_url:
            from urllib.parse import urlparse, urlunparse
            parsed = urlparse(repo_url)
            clone_url = urlunparse(parsed._replace(
                netloc=f"{token}@{parsed.hostname}"
            ))

        try:
            subprocess.run(
                ["git", "clone", "--depth=1", f"--branch={branch}", clone_url, tmp_dir],
                check=True, capture_output=True, text=True, timeout=120,
            )
            return tmp_dir
        except subprocess.CalledProcessError as e:
            shutil.rmtree(tmp_dir, ignore_errors=True)
            raise RuntimeError(f"Failed to clone GitHub repo: {e.stderr}")

    def test_github_repo(self, repo_url: str, branch: str = None, github_token: str = None) -> dict:
        """
        Test GitHub repo accessibility using git ls-remote (no full clone).
        Returns dict with 'accessible', 'branches', and optional 'error'.
        """
        from urllib.parse import urlparse, urlunparse

        token = github_token or settings.github_token
        check_url = repo_url
        if token and "github.com" in repo_url:
            parsed = urlparse(repo_url)
            check_url = urlunparse(parsed._replace(
                netloc=f"{token}@{parsed.hostname}"
            ))

        try:
            cmd = ["git", "ls-remote", "--heads", check_url]
            result = subprocess.run(
                cmd, check=True, capture_output=True, text=True, timeout=30,
            )
            # Parse branches from ls-remote output
            branches = []
            for line in result.stdout.strip().splitlines():
                parts = line.split("\t")
                if len(parts) == 2:
                    ref = parts[1].replace("refs/heads/", "")
                    branches.append(ref)

            branch_found = (branch in branches) if branch else True
            return {
                "accessible": True,
                "repo_url": repo_url,
                "branches": branches,
                "branch_found": branch_found,
                "requested_branch": branch,
            }
        except subprocess.CalledProcessError as e:
            err = e.stderr or "Authentication failed or repository not found"
            return {"accessible": False, "error": err}
        except subprocess.TimeoutExpired:
            return {"accessible": False, "error": "Connection timed out (30s)"}
        except Exception as e:
            return {"accessible": False, "error": str(e)}

    def get_source_path(
        self,
        source_mode: str,
        source_path: Optional[str] = None,
        repo_url: Optional[str] = None,
        branch: str = "main",
    ) -> tuple[str, bool]:
        """
        Resolve source path based on mode.
        Returns (path, is_temp) - is_temp=True means caller should clean up.
        """
        if source_mode == "local":
            if not source_path:
                raise ValueError("Local source path is required")
            source_path = source_path.strip()
            validation = self.validate_local_path(source_path)
            if not validation["valid"]:
                raise ValueError(validation["error"])
            return source_path, False

        elif source_mode == "gerrit":
            if not repo_url:
                raise ValueError("Gerrit repository URL is required")
            return self.clone_gerrit_repo(repo_url, branch), True

        elif source_mode == "github":
            if not repo_url:
                raise ValueError("GitHub repository URL is required")
            return self.clone_github_repo(repo_url, branch), True

        else:
            raise ValueError(f"Unknown source mode: {source_mode}")

    def cleanup_temp(self, path: str):
        """Remove a temporary cloned directory."""
        if path and os.path.exists(path) and "bugfixer_" in path:
            shutil.rmtree(path, ignore_errors=True)

    def get_file_list(self, source_path: str) -> list[dict]:
        """Get list of all source files in a directory."""
        return scan_source_tree(source_path)

    def get_file_content(self, file_path: str) -> Optional[str]:
        """Read content of a specific file."""
        return read_file_content(file_path)


source_service = SourceService()
