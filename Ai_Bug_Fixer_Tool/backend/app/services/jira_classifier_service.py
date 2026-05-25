"""
jira_classifier_service.py

Classifies Jira tickets from a saved filter using the component metadata
(one_line_metadata_v2.csv) and the AI LLM, then maps each classified
component to a GitHub repo via Repo_metadata.csv.

The GitHub base URL is always:  https://github.com/rdkcentral/<repo>
"""

import csv
import json
import logging
import re
import time
from pathlib import Path
from typing import Optional

import pandas as pd
import requests
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, SecretStr

from app.config import settings

logger = logging.getLogger(__name__)

GITHUB_BASE_URL = "https://github.com/rdkcentral"
JIRA_FILTER_ID = "443047"

# Project root  (backend/app/services/ → ../../..)
_SERVICE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = _SERVICE_DIR.parent.parent.parent
METADATA_CSV = PROJECT_ROOT / "one_line_metadata_v2.csv"
REPO_METADATA_CSV = PROJECT_ROOT / "Repo_metadata.csv"

CLASSIFY_SYSTEM_PROMPT = """You are an RDK specialist tasked with classifying JIRA tickets into appropriate RDK software components, functions, or modules.

Process:
1. Carefully read and understand the JIRA ticket summary and description.
2. CRITICAL: Identify the trigger/entry point - Determine WHERE the issue originates.
3. Internally summarize the technical context based on rdk codebase to clarify the core issue.
4. Compare the ticket contents against a dictionary of known RDK components and their responsibilities.
5. Prioritize interface/trigger components - If the issue originates from WebUI, WebPA, TR-069, or another interface component, assign HIGHER confidence to that trigger component.
6. Apply deep reasoning to determine how the issue aligns with specific RDK components.
7. Use exact match logic, semantic cues, keywords, and system knowledge.
8. Assign the most appropriate components — do not return 'No match' unless absolutely necessary.

Confidence Scoring:
- High (0.8–1.0): Ticket prefix, error codes, or keywords clearly point to a component.
- Medium (0.5–0.7): Partial mapping with minor ambiguity.
- Low (0.1–0.4): Weak/indirect association.
- No match (0.0): Too vague or generic with no signal.

Scoring rules:
- No two components may have the same score.
- Score all components uniquely (no ties).

Output Format — always respond in a JSON array:
[
  {"component": "<name>", "reason": "<reason>", "confidence": <0-1>}
]
"""


class JiraClassifiedTicket(BaseModel):
    issue_key: str
    assigned_component: Optional[str] = None
    github_repo: Optional[str] = None
    github_url: Optional[str] = None


class JiraClassifierService:

    def _get_headers(self) -> dict:
        token = settings.jira_api_token
        return {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }

    def _get_api_base(self) -> str:
        base = (settings.jira_url or "").rstrip("/")
        if not base.endswith("/rest/api/2"):
            base = base + "/rest/api/2"
        return base

    def _get_llm(self) -> ChatOpenAI:
        return ChatOpenAI(
            model=settings.openai_model or "gpt-4o",
            openai_api_base=settings.openai_base_url or "",
            api_key=SecretStr(settings.openai_api_key or ""),
            streaming=False,
        )

    # ── Metadata ──────────────────────────────────────────────────────────

    def load_component_metadata(self) -> Optional[dict]:
        path = METADATA_CSV
        if not path.exists():
            logger.error(f"Metadata CSV not found: {path}")
            return None
        try:
            df = pd.read_csv(str(path))
        except Exception as e:
            logger.error(f"Failed to read metadata CSV: {e}")
            return None

        if len(df.columns) < 2:
            logger.error("Metadata CSV must have at least 2 columns")
            return None

        component_col = df.columns[0]
        description_col = df.columns[1]

        result = {}
        for _, row in df.iterrows():
            name = str(row.get(component_col, "")).strip().lower()
            desc = str(row.get(description_col, "")).strip()
            if name:
                result[name] = {"description": desc}
        return result

    def lookup_github_repo(self, component_name: str) -> Optional[str]:
        if not REPO_METADATA_CSV.exists():
            return None
        try:
            with open(str(REPO_METADATA_CSV), "r", encoding="utf-8") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    if row["Component"].strip().lower() == component_name.strip().lower():
                        return row["Github Repo"].strip()
        except Exception as e:
            logger.warning(f"Error reading Repo_metadata.csv: {e}")
        return None

    # ── Jira ──────────────────────────────────────────────────────────────

    def fetch_filter_tickets(self, filter_id: str = "") -> list[str]:
        fid = filter_id or JIRA_FILTER_ID
        api_base = self._get_api_base()
        headers = self._get_headers()

        filter_resp = requests.get(
            f"{api_base}/filter/{fid}",
            headers=headers, timeout=10,
        )
        if filter_resp.status_code != 200:
            raise RuntimeError(
                f"Failed to fetch Jira filter {JIRA_FILTER_ID}: "
                f"{filter_resp.status_code} {filter_resp.text[:200]}"
            )
        jql = filter_resp.json().get("jql", "")
        logger.info(f"Filter JQL: {jql}")

        search_resp = requests.get(
            f"{api_base}/search",
            params={"jql": jql, "fields": "key,summary,description", "maxResults": 50},
            headers=headers, timeout=10,
        )
        if search_resp.status_code != 200:
            raise RuntimeError(
                f"Jira search failed: {search_resp.status_code} {search_resp.text[:200]}"
            )
        issues = search_resp.json().get("issues", [])
        keys = [i.get("key") for i in issues if i.get("key")]
        logger.info(f"Retrieved {len(keys)} issues: {keys}")
        return keys

    def fetch_ticket_details(self, key: str) -> dict:
        api_base = self._get_api_base()
        headers = self._get_headers()
        resp = requests.get(
            f"{api_base}/issue/{key}/",
            params={"fields": "*all"},
            headers=headers, timeout=30,
        )
        resp.raise_for_status()
        fields = resp.json().get("fields", {})
        return {
            "summary": fields.get("summary", "") or "",
            "description": fields.get("description", "") or "",
        }

    # ── LLM classification ────────────────────────────────────────────────

    def _parse_llm_response(self, raw: str) -> list[dict]:
        cleaned = raw.strip()
        for prefix in ("```json", "```"):
            if cleaned.startswith(prefix):
                cleaned = cleaned[len(prefix):]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError:
            match = re.search(r"\[\s*\{.*\}\s*\]", cleaned, re.DOTALL)
            if match:
                try:
                    parsed = json.loads(match.group(0))
                except Exception:
                    return [{"component": "Error", "confidence": 0.0}]
            else:
                return [{"component": "Error", "confidence": 0.0}]

        if isinstance(parsed, dict):
            lists = [v for v in parsed.values() if isinstance(v, list)]
            parsed = lists[0] if lists else [parsed]
        elif not isinstance(parsed, list):
            parsed = [{"component": "Error", "confidence": 0.0}]
        return parsed

    def classify_ticket(
        self,
        key_id: str,
        component_descriptions: dict,
        summary: str,
        description: str,
    ) -> Optional[list[dict]]:
        llm = self._get_llm()
        description_text = "\n".join(
            f"- {name}: {meta['description']}"
            for name, meta in component_descriptions.items()
        )
        user_prompt = (
            f"Jira Ticket Summary and description: "
            f"[{{'summary': {repr(summary)}, 'description': {repr(description)}}}]\n"
            f"Please classify this ticket using ONLY the following components:\n"
            f"--- COMPONENT LIST ---\n{description_text}\n--- END COMPONENT LIST ---"
        )
        messages = [
            {"role": "system", "content": CLASSIFY_SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ]

        max_retries = 3
        for attempt in range(1, max_retries + 1):
            try:
                response = llm.invoke(messages)
                return self._parse_llm_response(response.content)
            except Exception as e:
                if attempt < max_retries:
                    wait = attempt * 5
                    logger.warning(f"[Retry {attempt}/{max_retries}] LLM error for {key_id}: {e}. Retrying in {wait}s")
                    time.sleep(wait)
                else:
                    logger.error(f"LLM failed after {max_retries} attempts for {key_id}: {e}")
                    return None
        return None

    def _select_best_component(self, predictions: list[dict]) -> Optional[str]:
        trigger_components = ["webui", "webpa", "tr-069", "tr069", "snmp", "xconf", "cli"]
        highest_comp, highest_score = None, 0.0
        trigger_comp, trigger_score = None, 0.0
        device_comp, device_score = None, 0.0

        for match in predictions:
            comp = match.get("component", "").lower().strip()
            conf = float(match.get("confidence", 0) or 0)
            if conf > highest_score:
                highest_score = conf
                highest_comp = comp
            if ("xb10" in comp or "xer10" in comp) and conf > device_score:
                device_score = conf
                device_comp = comp
            if any(t in comp for t in trigger_components) and conf > trigger_score:
                trigger_score = conf
                trigger_comp = comp

        if device_comp and device_score >= 0.9:
            return device_comp
        if trigger_comp and trigger_score > highest_score:
            return trigger_comp
        return highest_comp

    # ── Main entry point ──────────────────────────────────────────────────

    def classify_single_ticket(self, bug_id: str) -> dict:
        """
        Classify a single Jira ticket and return its component + GitHub repo.
        Returns a dict with issue_key, summary, assigned_component, github_repo, github_url, all_predictions.
        """
        component_meta = self.load_component_metadata()
        if not component_meta:
            raise RuntimeError("Could not load component metadata from one_line_metadata_v2.csv")

        # Handle full URLs
        if "/" in bug_id:
            bug_id = bug_id.rstrip("/").split("/")[-1]

        details = self.fetch_ticket_details(bug_id)
        predictions = self.classify_ticket(
            key_id=bug_id,
            component_descriptions=component_meta,
            summary=details["summary"],
            description=details["description"],
        )
        if not predictions:
            return {
                "issue_key": bug_id,
                "summary": details["summary"],
                "error": "AI classification returned no results",
            }

        best_component = self._select_best_component(predictions)
        github_repo = self.lookup_github_repo(best_component) if best_component else None
        github_url = f"{GITHUB_BASE_URL}/{github_repo}" if github_repo else None

        logger.info(f"Repo lookup: {bug_id} → component={best_component}, repo={github_repo}, url={github_url}")
        return {
            "issue_key": bug_id,
            "summary": details["summary"],
            "assigned_component": best_component,
            "github_repo": github_repo,
            "github_url": github_url,
            "all_predictions": predictions,
        }

    def classify_filter_repos(self, filter_id: str) -> list[dict]:
        """
        Classify all tickets in a Jira filter and return component + GitHub repo for each.
        Like classify_filter but returns repo lookup results (no full analysis).
        """
        component_meta = self.load_component_metadata()
        if not component_meta:
            raise RuntimeError("Could not load component metadata from one_line_metadata_v2.csv")

        ticket_keys = self.fetch_filter_tickets(filter_id)
        results: list[dict] = []

        for key in ticket_keys:
            logger.info(f"Repo lookup (filter): classifying {key}...")
            try:
                result = self.classify_single_ticket(key)
                results.append(result)
            except Exception as e:
                logger.error(f"Failed to classify {key}: {e}")
                results.append({"issue_key": key, "error": str(e), "all_predictions": []})

        return results

    def classify_filter(self, filter_id: str = "") -> list[JiraClassifiedTicket]:
        """
        Run the full classification pipeline for the given (or default) Jira filter.
        Returns a list of JiraClassifiedTicket objects with component & GitHub repo.
        """
        component_meta = self.load_component_metadata()
        if not component_meta:
            raise RuntimeError("Could not load component metadata from one_line_metadata_v2.csv")

        ticket_keys = self.fetch_filter_tickets(filter_id)
        results: list[JiraClassifiedTicket] = []

        for key in ticket_keys:
            logger.info(f"Classifying {key}...")
            try:
                details = self.fetch_ticket_details(key)
            except Exception as e:
                logger.error(f"Failed to fetch {key}: {e}")
                results.append(JiraClassifiedTicket(issue_key=key))
                continue

            predictions = self.classify_ticket(
                key_id=key,
                component_descriptions=component_meta,
                summary=details["summary"],
                description=details["description"],
            )
            if not predictions:
                results.append(JiraClassifiedTicket(issue_key=key))
                continue

            best_component = self._select_best_component(predictions)
            github_repo = self.lookup_github_repo(best_component) if best_component else None
            github_url = f"{GITHUB_BASE_URL}/{github_repo}" if github_repo else None

            logger.info(f"  {key} → component={best_component}, repo={github_repo}, url={github_url}")
            results.append(JiraClassifiedTicket(
                issue_key=key,
                assigned_component=best_component,
                github_repo=github_repo,
                github_url=github_url,
            ))

        return results


jira_classifier_service = JiraClassifierService()
