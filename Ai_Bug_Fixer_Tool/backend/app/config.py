"""
config.py — Compatibility shim.

All services import `settings` from here.
Actual configuration loading and persistence is handled by
app.core.config_manager (reads/writes backend/config/*.yaml).
"""
from app.core.config_manager import settings  # noqa: F401
