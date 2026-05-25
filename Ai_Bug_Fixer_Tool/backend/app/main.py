import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.version import APP_VERSION
from app.routes import bugs, analysis, history, source, settings as settings_routes

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting AI Bug Fixer Tool backend...")
    await init_db()
    logger.info("Database initialized")
    logger.info(f"AI provider: Comcast LLM Gateway (gpt-4o) via {settings.openai_base_url}")
    yield
    logger.info("Shutting down AI Bug Fixer Tool backend...")


app = FastAPI(
    title="AI Bug Fixer Tool",
    description="AI-powered tool for analyzing Jira bugs and suggesting code fixes for C/C++ embedded projects",
    version=APP_VERSION,
    lifespan=lifespan,
)

# CORS - allow frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register routes
app.include_router(bugs.router)
app.include_router(analysis.router)
app.include_router(history.router)
app.include_router(source.router)
app.include_router(settings_routes.router)


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "version": APP_VERSION,
        "ai_provider": settings.ai_provider,
        "jira_configured": bool(settings.jira_url and settings.jira_api_token),
    }
