from fastapi import APIRouter, HTTPException
from app.core.config_manager import settings
from app.models.settings import AppSettings, SettingsUpdate, JiraConfig, AIConfig, SourceConfig
from app.services.jira_service import jira_service
from app.services.ai_service import ai_service

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("/", response_model=AppSettings)
async def get_settings():
    """Get current application settings (sensitive tokens masked)."""
    return AppSettings(
        jira=JiraConfig(
            jira_url=settings.jira_url,
            jira_email=settings.jira_email,
            jira_api_token="***" if settings.jira_api_token else "",
        ),
        ai=AIConfig(
            ai_provider=settings.ai_provider,
            openai_api_key="***" if settings.openai_api_key else "",
            openai_model=settings.openai_model,
            openai_base_url=settings.openai_base_url,
        ),
        source=SourceConfig(
            default_source_mode=settings.default_source_mode,
            gerrit_url=settings.gerrit_url,
            gerrit_username=settings.gerrit_username,
            gerrit_password="***" if settings.gerrit_password else "",
            github_token="***" if settings.github_token else "",
            github_org=settings.github_org,
        ),
    )


@router.put("/")
async def update_settings(update: SettingsUpdate):
    """
    Update application settings.
    Changes are persisted to backend/config/*.yaml and survive server restarts.
    """
    if update.jira:
        j = update.jira
        settings.update_jira(
            jira_url=j.jira_url or None,
            jira_email=j.jira_email if j.jira_email is not None else None,
            jira_api_token=j.jira_api_token if j.jira_api_token and j.jira_api_token != "***" else None,
        )
        jira_service._client = None  # Reset cached Jira client

    if update.ai:
        a = update.ai
        settings.update_ai(
            provider=a.ai_provider or None,
            openai_api_key=a.openai_api_key if a.openai_api_key and a.openai_api_key != "***" else None,
            openai_model=a.openai_model or None,
            openai_base_url=a.openai_base_url or None,
        )

    if update.source:
        s = update.source
        settings.update_source(
            default_source_mode=s.default_source_mode or None,
            gerrit_url=s.gerrit_url or None,
            gerrit_username=s.gerrit_username or None,
            gerrit_password=s.gerrit_password if s.gerrit_password and s.gerrit_password != "***" else None,
            github_token=s.github_token if s.github_token and s.github_token != "***" else None,
            github_org=s.github_org or None,
        )

    return {"message": "Settings saved to config files"}


@router.post("/test-jira")
async def test_jira_connection(config: JiraConfig = None):
    """Test Jira connection with current or provided credentials."""
    if config and config.jira_api_token and config.jira_api_token != "***":
        result = jira_service.test_connection(
            url=config.jira_url,
            email=config.jira_email,
            token=config.jira_api_token,
        )
    else:
        result = jira_service.test_connection()
    return result


@router.post("/test-ai")
async def test_ai_connection():
    """Test AI provider (Ollama/OpenAI) connection."""
    result = await ai_service.test_connection()
    return result


@router.get("/config-files")
async def get_config_file_paths():
    """Return paths to the YAML config files for reference."""
    from app.core.config_manager import CONFIG_DIR
    return {
        "config_directory": str(CONFIG_DIR),
        "files": {
            "jira":   str(CONFIG_DIR / "jira.yaml"),
            "ai":     str(CONFIG_DIR / "ai.yaml"),
            "source": str(CONFIG_DIR / "source.yaml"),
            "app":    str(CONFIG_DIR / "app.yaml"),
        },
    }
