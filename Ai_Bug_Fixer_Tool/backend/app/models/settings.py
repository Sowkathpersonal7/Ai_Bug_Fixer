from pydantic import BaseModel
from typing import Optional


class JiraConfig(BaseModel):
    jira_url: str
    jira_email: str
    jira_api_token: str


class AIConfig(BaseModel):
    ai_provider: str = "openai"
    openai_api_key: Optional[str] = None
    openai_model: str = "gpt-4o"
    openai_base_url: Optional[str] = None


class SourceConfig(BaseModel):
    default_source_mode: str = "local"
    gerrit_url: Optional[str] = None
    gerrit_username: Optional[str] = None
    gerrit_password: Optional[str] = None
    github_token: Optional[str] = None
    github_org: Optional[str] = None


class AppSettings(BaseModel):
    jira: JiraConfig
    ai: AIConfig
    source: SourceConfig


class SettingsUpdate(BaseModel):
    jira: Optional[JiraConfig] = None
    ai: Optional[AIConfig] = None
    source: Optional[SourceConfig] = None
