"""
ConfigManager — Framework-level configuration module.

Loads configuration from separate YAML files per module:
  backend/config/jira.yaml    → Jira connection settings
  backend/config/ai.yaml      → AI provider settings
  backend/config/source.yaml  → Source code / VCS settings
  backend/config/app.yaml     → Application server settings

Priority (highest → lowest):
  1. Environment variables (for CI/CD, Docker, or .env file)
  2. YAML config files (persistent, human-readable)
  3. Built-in defaults

Changes made via the Settings UI are written back to the YAML files
and persist across server restarts.
"""

import os
import logging
from pathlib import Path
from typing import Any, Optional

import yaml
from dotenv import load_dotenv

logger = logging.getLogger(__name__)

# Load .env file so env vars are available (backward compatibility)
load_dotenv(Path(__file__).resolve().parent.parent.parent / ".env")

# backend/config/ directory
CONFIG_DIR = Path(__file__).resolve().parent.parent.parent / "config"

# ── Default values ─────────────────────────────────────────────────────────
_JIRA_DEFAULTS: dict[str, Any] = {
    "jira_url": "",
    "jira_email": "",
    "jira_api_token": "",
}

_AI_DEFAULTS: dict[str, Any] = {
    "provider": "ollama",
    "ollama_url": "http://localhost:11434",
    "ollama_model": "deepseek-coder-v2:16b",
    "openai_api_key": "",
    "openai_model": "gpt-4o",
    "openai_base_url": "",
}

_SOURCE_DEFAULTS: dict[str, Any] = {
    "default_source_mode": "local",
    "gerrit_url": "",
    "gerrit_username": "",
    "gerrit_password": "",
    "github_token": "",
    "github_org": "",
}

_APP_DEFAULTS: dict[str, Any] = {
    "host": "0.0.0.0",
    "port": 8000,
    "log_level": "info",
    "database_url": "sqlite+aiosqlite:///./bug_fixer.db",
}


class ConfigManager:
    """
    Central configuration manager for the AI Bug Fixer Tool.

    Reads from YAML config files in backend/config/.
    Env vars override YAML values (for CI/CD compatibility).
    Changes saved via update_*() methods persist to YAML files.
    """

    def __init__(self):
        CONFIG_DIR.mkdir(parents=True, exist_ok=True)
        self._jira = self._load_yaml("jira.yaml", _JIRA_DEFAULTS)
        self._ai = self._load_yaml("ai.yaml", _AI_DEFAULTS)
        self._source = self._load_yaml("source.yaml", _SOURCE_DEFAULTS)
        self._app = self._load_yaml("app.yaml", _APP_DEFAULTS)
        self._apply_env_overrides()
        logger.info(f"ConfigManager loaded from {CONFIG_DIR}")

    # ── YAML I/O ────────────────────────────────────────────────────────────

    def _load_yaml(self, filename: str, defaults: dict) -> dict:
        """Load a YAML config file, merging with defaults for any missing keys."""
        path = CONFIG_DIR / filename
        if path.exists():
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = yaml.safe_load(f) or {}
                # Merge: defaults fill in any keys not present in file
                return {**defaults, **{k: v for k, v in data.items() if k in defaults}}
            except Exception as e:
                logger.warning(f"Failed to load {filename}: {e} — using defaults")
        else:
            logger.info(f"{filename} not found — creating with defaults")
        # File doesn't exist yet — return defaults (file will be created on first save)
        return dict(defaults)

    def _save_yaml(self, filename: str, data: dict):
        """Save a section back to its YAML file, preserving comment header."""
        path = CONFIG_DIR / filename
        try:
            with open(path, "w", encoding="utf-8") as f:
                yaml.dump(data, f, default_flow_style=False, allow_unicode=True, sort_keys=False)
            logger.info(f"Saved config to {filename}")
        except Exception as e:
            logger.error(f"Failed to save {filename}: {e}")

    # ── Environment variable overrides ──────────────────────────────────────

    def _apply_env_overrides(self):
        """Apply environment variable overrides (env vars take highest priority)."""
        _override(self._jira, {
            "jira_url":       os.getenv("JIRA_URL"),
            "jira_email":     os.getenv("JIRA_EMAIL"),
            "jira_api_token": os.getenv("JIRA_API_TOKEN"),
        })
        _override(self._ai, {
            "provider":         os.getenv("AI_PROVIDER"),
            "ollama_url":       os.getenv("OLLAMA_URL"),
            "ollama_model":     os.getenv("OLLAMA_MODEL"),
            "openai_api_key":   os.getenv("OPENAI_API_KEY"),
            "openai_model":     os.getenv("OPENAI_MODEL"),
            "openai_base_url":  os.getenv("OPENAI_BASE_URL"),
        })
        _override(self._source, {
            "gerrit_url":      os.getenv("GERRIT_URL"),
            "gerrit_username": os.getenv("GERRIT_USERNAME"),
            "gerrit_password": os.getenv("GERRIT_PASSWORD"),
            "github_token":    os.getenv("GITHUB_TOKEN"),
            "github_org":      os.getenv("GITHUB_ORG"),
        })
        _override(self._app, {
            "host":         os.getenv("APP_HOST"),
            "port":         os.getenv("APP_PORT"),
            "log_level":    os.getenv("LOG_LEVEL"),
            "database_url": os.getenv("DATABASE_URL"),
        })

    # ── JIRA properties ─────────────────────────────────────────────────────

    @property
    def jira_url(self) -> str:
        return self._jira.get("jira_url", "")

    @property
    def jira_email(self) -> str:
        return self._jira.get("jira_email", "")

    @property
    def jira_api_token(self) -> str:
        return self._jira.get("jira_api_token", "")

    def update_jira(self, jira_url: Optional[str] = None,
                    jira_email: Optional[str] = None,
                    jira_api_token: Optional[str] = None):
        """Update Jira settings and persist to config/jira.yaml."""
        if jira_url is not None:
            self._jira["jira_url"] = jira_url
        if jira_email is not None:
            self._jira["jira_email"] = jira_email
        if jira_api_token is not None:
            self._jira["jira_api_token"] = jira_api_token
        self._save_yaml("jira.yaml", self._jira)

    # ── AI properties ───────────────────────────────────────────────────────

    @property
    def ai_provider(self) -> str:
        return self._ai.get("provider", "ollama")

    @property
    def ollama_url(self) -> str:
        return self._ai.get("ollama_url", "http://localhost:11434")

    @property
    def ollama_model(self) -> str:
        return self._ai.get("ollama_model", "deepseek-coder-v2:16b")

    @property
    def openai_api_key(self) -> str:
        return self._ai.get("openai_api_key", "")

    @property
    def openai_model(self) -> str:
        return self._ai.get("openai_model", "gpt-4o")

    @property
    def openai_base_url(self) -> str:
        return self._ai.get("openai_base_url", "")

    def update_ai(self, provider: Optional[str] = None,
                  ollama_url: Optional[str] = None,
                  ollama_model: Optional[str] = None,
                  openai_api_key: Optional[str] = None,
                  openai_model: Optional[str] = None,
                  openai_base_url: Optional[str] = None):
        """Update AI settings and persist to config/ai.yaml."""
        if provider is not None:
            self._ai["provider"] = provider
        if ollama_url is not None:
            self._ai["ollama_url"] = ollama_url
        if ollama_model is not None:
            self._ai["ollama_model"] = ollama_model
        if openai_api_key is not None:
            self._ai["openai_api_key"] = openai_api_key
        if openai_model is not None:
            self._ai["openai_model"] = openai_model
        if openai_base_url is not None:
            self._ai["openai_base_url"] = openai_base_url
        self._save_yaml("ai.yaml", self._ai)

    # ── Source properties ───────────────────────────────────────────────────

    @property
    def default_source_mode(self) -> str:
        return self._source.get("default_source_mode", "local")

    @property
    def gerrit_url(self) -> str:
        return self._source.get("gerrit_url", "")

    @property
    def gerrit_username(self) -> str:
        return self._source.get("gerrit_username", "")

    @property
    def gerrit_password(self) -> str:
        return self._source.get("gerrit_password", "")

    @property
    def github_token(self) -> str:
        return self._source.get("github_token", "")

    @property
    def github_org(self) -> str:
        return self._source.get("github_org", "")

    def update_source(self, default_source_mode: Optional[str] = None,
                      gerrit_url: Optional[str] = None,
                      gerrit_username: Optional[str] = None,
                      gerrit_password: Optional[str] = None,
                      github_token: Optional[str] = None,
                      github_org: Optional[str] = None):
        """Update source settings and persist to config/source.yaml."""
        if default_source_mode is not None:
            self._source["default_source_mode"] = default_source_mode
        if gerrit_url is not None:
            self._source["gerrit_url"] = gerrit_url
        if gerrit_username is not None:
            self._source["gerrit_username"] = gerrit_username
        if gerrit_password is not None:
            self._source["gerrit_password"] = gerrit_password
        if github_token is not None:
            self._source["github_token"] = github_token
        if github_org is not None:
            self._source["github_org"] = github_org
        self._save_yaml("source.yaml", self._source)

    # ── App properties ──────────────────────────────────────────────────────

    @property
    def app_host(self) -> str:
        return str(self._app.get("host", "0.0.0.0"))

    @property
    def app_port(self) -> int:
        return int(self._app.get("port", 8000))

    @property
    def log_level(self) -> str:
        return str(self._app.get("log_level", "info"))

    @property
    def database_url(self) -> str:
        return str(self._app.get("database_url", "sqlite+aiosqlite:///./bug_fixer.db"))

    @property
    def async_database_url(self) -> str:
        url = self.database_url
        if url.startswith("sqlite:///") and "aiosqlite" not in url:
            url = url.replace("sqlite:///", "sqlite+aiosqlite:///", 1)
        return url


def _override(section: dict, overrides: dict):
    """Apply non-empty env var overrides to a config section."""
    for key, value in overrides.items():
        if value is not None and value != "":
            section[key] = value


# Singleton instance — import this everywhere
settings = ConfigManager()
