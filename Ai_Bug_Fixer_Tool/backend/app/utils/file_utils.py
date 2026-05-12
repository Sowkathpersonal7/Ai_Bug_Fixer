import os
from pathlib import Path
from typing import Optional


# Allowed C/C++ and shell file extensions
SOURCE_EXTENSIONS = {
    ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".hh", ".hxx",
    ".sh", ".bash", ".zsh", ".ksh",
    ".mk", ".mak",
    ".py",
}

# Additional config files that may be relevant
CONFIG_EXTENSIONS = {
    ".conf", ".cfg", ".ini", ".json", ".xml", ".yaml", ".yml",
    ".properties", ".env", ".txt",
}

# Known script/service directories where files lack extensions
SCRIPT_DIRS = {"init.d", "rdk", "scripts", "bin", "sbin"}

IGNORE_DIRS = {
    ".git", ".svn", "node_modules", "__pycache__", ".vscode",
    "build", "out", "bin", "obj", ".idea",
}

MAX_FILE_SIZE = 500_000  # 500KB per file


def _is_text_file(path: Path) -> bool:
    """Check if a file without a known extension is a text/script file."""
    try:
        with open(path, "rb") as f:
            chunk = f.read(512)
        # Check for shebang
        if chunk.startswith(b"#!"):
            return True
        # Check if it's mostly printable text
        if not chunk:
            return False
        text_chars = sum(1 for b in chunk if b in range(32, 127) or b in (9, 10, 13))
        return text_chars / len(chunk) > 0.85
    except Exception:
        return False


def is_source_file(path: Path) -> bool:
    return path.suffix.lower() in SOURCE_EXTENSIONS


def is_config_file(path: Path) -> bool:
    return path.suffix.lower() in CONFIG_EXTENSIONS


def is_script_file(path: Path) -> bool:
    """Check if a file in a known script directory is a script (even without extension)."""
    if path.suffix:  # has extension — handled by other checks
        return False
    # Files in init.d, rdk/scripts, etc. are usually shell scripts
    if any(d in path.parts for d in SCRIPT_DIRS):
        return _is_text_file(path)
    return False


def scan_source_tree(root_path: str, include_configs: bool = True) -> list[dict]:
    """Scan a directory tree and return metadata for all source files."""
    root = Path(root_path)
    if not root.exists() or not root.is_dir():
        raise FileNotFoundError(f"Source directory not found: {root_path}")

    files = []
    for item in root.rglob("*"):
        if any(ignored in item.parts for ignored in IGNORE_DIRS):
            continue
        if not item.is_file():
            continue
        if item.stat().st_size > MAX_FILE_SIZE:
            continue

        is_src = is_source_file(item)
        is_cfg = is_config_file(item)
        is_script = is_script_file(item)

        if is_src or is_script or (include_configs and is_cfg):
            file_type = "source" if (is_src or is_script) else "config"
            files.append({
                "path": str(item.relative_to(root)),
                "absolute_path": str(item),
                "extension": item.suffix.lower() if item.suffix else "(script)",
                "size": item.stat().st_size,
                "type": file_type,
            })

    return files


def read_file_content(file_path: str) -> Optional[str]:
    """Safely read a file's content."""
    path = Path(file_path)
    if not path.exists() or not path.is_file():
        return None
    if path.stat().st_size > MAX_FILE_SIZE:
        return None
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return None


def search_files_by_keyword(root_path: str, keyword: str) -> list[dict]:
    """Search all source files for a keyword and return matching lines."""
    matches = []
    files = scan_source_tree(root_path)

    keyword_lower = keyword.lower()
    for file_info in files:
        content = read_file_content(file_info["absolute_path"])
        if not content:
            continue

        for line_num, line in enumerate(content.split("\n"), 1):
            if keyword_lower in line.lower():
                matches.append({
                    "file": file_info["path"],
                    "line_number": line_num,
                    "line_content": line.strip(),
                })

    return matches


def get_file_context(file_path: str, line_number: int, context_lines: int = 20) -> str:
    """Get surrounding context around a specific line in a file."""
    content = read_file_content(file_path)
    if not content:
        return ""

    lines = content.split("\n")
    start = max(0, line_number - context_lines - 1)
    end = min(len(lines), line_number + context_lines)

    context_lines_list = []
    for i in range(start, end):
        marker = " >> " if i == line_number - 1 else "    "
        context_lines_list.append(f"{i + 1:5d}{marker}{lines[i]}")

    return "\n".join(context_lines_list)
