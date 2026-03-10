#!/usr/bin/env python3
"""
External Integrations Improvements Module
============================================
  13.1-13.10: OpenAlex, Zotero, ORCID, Semantic Scholar, Google Scholar,
  Notion, reference manager, institutional repo, email/calendar, webhooks
"""

from __future__ import annotations
import json, os, time, re
from typing import Optional
from pathlib import Path


# 13.1 OpenAlex Paper Import
class OpenAlexClient:
    """Import papers from OpenAlex API."""
    BASE_URL = "https://api.openalex.org"
    def __init__(self, email: str = ""):
        self.email = email
    def search_works(self, query: str, limit: int = 25) -> list[dict]:
        try:
            import requests
            params = {"search": query, "per_page": limit}
            if self.email:
                params["mailto"] = self.email
            resp = requests.get(f"{self.BASE_URL}/works", params=params, timeout=15)
            if resp.status_code == 200:
                return [self._normalize(w) for w in resp.json().get("results", [])]
        except Exception:
            pass
        return []
    def _normalize(self, work: dict) -> dict:
        return {
            "title": work.get("title", ""),
            "doi": work.get("doi", ""),
            "year": work.get("publication_year"),
            "authors": [a.get("author", {}).get("display_name", "") for a in work.get("authorships", [])[:5]],
            "abstract": work.get("abstract_inverted_index", {}),
            "source": "openalex",
            "openalex_id": work.get("id", ""),
        }


# 13.2 Zotero Integration
class ZoteroClient:
    """Sync with Zotero library (stub - requires API key)."""
    def __init__(self, user_id: str = "", api_key: str = ""):
        self.user_id = user_id
        self.api_key = api_key
        self.base_url = f"https://api.zotero.org/users/{user_id}"
    def get_items(self, limit: int = 50) -> list[dict]:
        if not self.api_key:
            return []
        try:
            import requests
            resp = requests.get(
                f"{self.base_url}/items",
                headers={"Zotero-API-Key": self.api_key},
                params={"limit": limit, "format": "json"},
                timeout=15,
            )
            return resp.json() if resp.status_code == 200 else []
        except Exception:
            return []


# 13.3 ORCID Author Identification
class ORCIDClient:
    """Look up authors by ORCID."""
    def search(self, name: str) -> list[dict]:
        try:
            import requests
            resp = requests.get(
                "https://pub.orcid.org/v3.0/search/",
                params={"q": name},
                headers={"Accept": "application/json"},
                timeout=10,
            )
            if resp.status_code == 200:
                results = resp.json().get("result", [])
                return [{"orcid": r.get("orcid-identifier", {}).get("path", ""),
                         "uri": r.get("orcid-identifier", {}).get("uri", "")} for r in results[:10]]
        except Exception:
            pass
        return []


# 13.4 Semantic Scholar
class SemanticScholarClient:
    """Search papers via Semantic Scholar API."""
    BASE = "https://api.semanticscholar.org/graph/v1"
    def search(self, query: str, limit: int = 20) -> list[dict]:
        try:
            import requests
            resp = requests.get(
                f"{self.BASE}/paper/search",
                params={"query": query, "limit": limit,
                        "fields": "title,year,authors,abstract,citationCount"},
                timeout=15,
            )
            if resp.status_code == 200:
                return resp.json().get("data", [])
        except Exception:
            pass
        return []


# 13.5 Google Scholar Alerts (stub)
class ScholarAlertParser:
    """Parse Google Scholar email alerts."""
    def parse_alert_email(self, email_html: str) -> list[dict]:
        papers = []
        titles = re.findall(r'class="gse_alrt_title"[^>]*>(.*?)</a>', email_html, re.S)
        for title in titles:
            clean = re.sub(r"<[^>]+>", "", title).strip()
            if clean:
                papers.append({"title": clean, "source": "google_scholar_alert"})
        return papers


# 13.6 Notion Sync (stub)
class NotionSync:
    """Bidirectional sync with Notion databases."""
    def __init__(self, token: str = "", database_id: str = ""):
        self.token = token or os.environ.get("NOTION_TOKEN", "")
        self.database_id = database_id
    def query_database(self, filter_obj: dict = None) -> list[dict]:
        if not self.token:
            return []
        try:
            import requests
            resp = requests.post(
                f"https://api.notion.com/v1/databases/{self.database_id}/query",
                headers={"Authorization": f"Bearer {self.token}",
                         "Notion-Version": "2022-06-28", "Content-Type": "application/json"},
                json={"filter": filter_obj} if filter_obj else {},
                timeout=15,
            )
            return resp.json().get("results", []) if resp.status_code == 200 else []
        except Exception:
            return []


# 13.7 Reference Manager Export
def export_references(papers: list[dict], format: str = "bibtex") -> str:
    """Export papers to reference manager format."""
    if format == "bibtex":
        entries = []
        for p in papers:
            authors = p.get("authors", [])
            author_str = " and ".join(authors[:3]) if isinstance(authors, list) else str(authors)
            key = re.sub(r"[^a-z]", "", (authors[0] if authors else "unknown").lower())[:10]
            entries.append(f"@article{{{key}{p.get('year', '')},\n"
                          f"  title={{{p.get('title', '')}}},\n"
                          f"  author={{{author_str}}},\n"
                          f"  year={{{p.get('year', '')}}},\n}}")
        return "\n\n".join(entries)
    elif format == "ris":
        lines = []
        for p in papers:
            lines.extend(["TY  - JOUR", f"TI  - {p.get('title', '')}", f"PY  - {p.get('year', '')}"])
            for a in p.get("authors", [])[:5]:
                lines.append(f"AU  - {a}")
            lines.append("ER  -\n")
        return "\n".join(lines)
    return json.dumps(papers, indent=2)


# 13.8 Institutional Repository (stub)
class InstitutionalRepo:
    """Interface with institutional repositories via OAI-PMH."""
    def __init__(self, base_url: str):
        self.base_url = base_url
    def harvest(self, set_spec: str = "", limit: int = 100) -> list[dict]:
        try:
            import requests
            params = {"verb": "ListRecords", "metadataPrefix": "oai_dc"}
            if set_spec:
                params["set"] = set_spec
            resp = requests.get(self.base_url, params=params, timeout=30)
            return [{"status": "harvested", "size": len(resp.text)}] if resp.status_code == 200 else []
        except Exception:
            return []


# 13.9 Email/Calendar Integration (stub)
class CalendarIntegration:
    """Integrate with calendar for research meeting tracking."""
    def __init__(self):
        self.events: list[dict] = []
    def add_event(self, title: str, date: str, notes: str = ""):
        self.events.append({"title": title, "date": date, "notes": notes,
                           "created": time.strftime("%Y-%m-%dT%H:%M:%S")})
    def upcoming(self, days: int = 7) -> list[dict]:
        return self.events[-10:]


# 13.10 Webhook/API Triggers
class WebhookManager:
    """Manage webhooks for external event triggers."""
    def __init__(self):
        self.hooks: dict[str, list[dict]] = {}
    def register(self, event: str, url: str, secret: str = ""):
        if event not in self.hooks:
            self.hooks[event] = []
        self.hooks[event].append({"url": url, "secret": secret, "active": True})
    def fire(self, event: str, payload: dict) -> list[dict]:
        results = []
        for hook in self.hooks.get(event, []):
            if not hook["active"]:
                continue
            try:
                import requests
                resp = requests.post(hook["url"], json=payload, timeout=10)
                results.append({"url": hook["url"], "status": resp.status_code})
            except Exception as e:
                results.append({"url": hook["url"], "error": str(e)})
        return results
