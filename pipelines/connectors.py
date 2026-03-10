#!/usr/bin/env python3
"""
External Connectors — Mendeley & Notion Integration
=====================================================
Pull papers, annotations, and notes from external services
into Edith's knowledge base.

Usage:
    # Mendeley: export library + annotations
    python -m pipelines.connectors mendeley --token YOUR_TOKEN

    # Notion: export research databases
    python -m pipelines.connectors notion --token YOUR_TOKEN --database-id DB_ID
"""

import json
import os
import time
import logging
from pathlib import Path
from typing import Optional
import urllib.request
import urllib.error

log = logging.getLogger("edith.connectors")


# ---------------------------------------------------------------------------
# Mendeley Connector
# ---------------------------------------------------------------------------

class MendeleyConnector:
    """Pull papers, annotations, and metadata from Mendeley.
    
    Mendeley API: https://api.mendeley.com
    Auth: OAuth2 access token (get from Mendeley settings → API)
    """

    BASE_URL = "https://api.mendeley.com"

    def __init__(self, access_token: str, output_dir: Path = None):
        self.token = access_token
        self.output_dir = Path(output_dir or "data/mendeley_import")
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def _get(self, endpoint: str, params: dict = None) -> dict:
        """Make authenticated GET request to Mendeley API."""
        url = f"{self.BASE_URL}{endpoint}"
        if params:
            query = "&".join(f"{k}={v}" for k, v in params.items())
            url += f"?{query}"

        req = urllib.request.Request(url, headers={
            "Authorization": f"Bearer {self.token}",
            "Accept": "application/vnd.mendeley-document.1+json",
        })
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            log.error(f"Mendeley API error: {e.code} {e.reason}")
            return {}

    def fetch_library(self, limit: int = 500) -> list:
        """Fetch all documents from your Mendeley library."""
        docs = []
        page = 0
        while len(docs) < limit:
            batch = self._get("/documents", {
                "limit": min(100, limit - len(docs)),
                "offset": page * 100,
                "view": "all",
            })
            if not batch:
                break
            if isinstance(batch, list):
                docs.extend(batch)
                if len(batch) < 100:
                    break
            else:
                break
            page += 1
            time.sleep(0.5)  # Rate limit

        log.info(f"Fetched {len(docs)} documents from Mendeley")
        return docs

    def fetch_annotations(self, document_id: str) -> list:
        """Fetch annotations/highlights for a specific document."""
        result = self._get(f"/annotations", {"document_id": document_id})
        return result if isinstance(result, list) else []

    def export_for_indexing(self) -> dict:
        """Export full Mendeley library in Edith-indexable format.
        
        Returns: {
            papers: [{title, authors, year, abstract, annotations, tags, ...}],
            stats: {total, with_annotations, ...}
        }
        """
        docs = self.fetch_library()
        papers = []
        annotated_count = 0

        for doc in docs:
            paper = {
                "id": doc.get("id", ""),
                "title": doc.get("title", ""),
                "authors": [
                    f"{a.get('last_name', '')}, {a.get('first_name', '')}"
                    for a in doc.get("authors", [])
                ],
                "year": doc.get("year", ""),
                "abstract": doc.get("abstract", ""),
                "source": doc.get("source", ""),  # journal name
                "tags": doc.get("tags", []),
                "keywords": doc.get("keywords", []),
                "type": doc.get("type", ""),
                "mendeley_url": doc.get("reader_url", ""),
                "annotations": [],
            }

            # Fetch annotations for this paper
            annots = self.fetch_annotations(doc["id"])
            if annots:
                annotated_count += 1
                for a in annots:
                    paper["annotations"].append({
                        "text": a.get("text", ""),
                        "note": a.get("note", ""),
                        "color": a.get("color", {}).get("r", 0),
                        "page": a.get("positions", [{}])[0].get("page", 0) if a.get("positions") else 0,
                    })

            papers.append(paper)

        # Save to disk
        output = {
            "papers": papers,
            "stats": {
                "total": len(papers),
                "with_annotations": annotated_count,
                "exported_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            }
        }
        output_path = self.output_dir / "mendeley_library.json"
        output_path.write_text(json.dumps(output, indent=2))
        log.info(f"Exported {len(papers)} papers to {output_path}")

        return output

    def to_indexable_text(self, paper: dict) -> str:
        """Convert a Mendeley paper to indexable text for ChromaDB."""
        parts = []
        parts.append(f"Title: {paper['title']}")
        if paper.get("authors"):
            parts.append(f"Authors: {', '.join(paper['authors'])}")
        if paper.get("year"):
            parts.append(f"Year: {paper['year']}")
        if paper.get("source"):
            parts.append(f"Journal: {paper['source']}")
        if paper.get("abstract"):
            parts.append(f"\nAbstract:\n{paper['abstract']}")
        if paper.get("annotations"):
            parts.append("\nYour Annotations:")
            for a in paper["annotations"]:
                if a.get("text"):
                    parts.append(f"  Highlighted: \"{a['text']}\"")
                if a.get("note"):
                    parts.append(f"  Note: {a['note']}")
        if paper.get("tags"):
            parts.append(f"\nTags: {', '.join(paper['tags'])}")
        return "\n".join(parts)


# ---------------------------------------------------------------------------
# Notion Connector
# ---------------------------------------------------------------------------

class NotionConnector:
    """Pull research notes and databases from Notion.
    
    Notion API: https://api.notion.com/v1
    Auth: Internal integration token (create at notion.so/my-integrations)
    """

    BASE_URL = "https://api.notion.com/v1"
    NOTION_VERSION = "2022-06-28"

    def __init__(self, token: str, output_dir: Path = None):
        self.token = token
        self.output_dir = Path(output_dir or "data/notion_import")
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def _post(self, endpoint: str, body: dict = None) -> dict:
        """Make authenticated POST request to Notion API."""
        url = f"{self.BASE_URL}{endpoint}"
        data = json.dumps(body or {}).encode()

        req = urllib.request.Request(url, data=data, method="POST", headers={
            "Authorization": f"Bearer {self.token}",
            "Notion-Version": self.NOTION_VERSION,
            "Content-Type": "application/json",
        })
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            log.error(f"Notion API error: {e.code} {e.reason}")
            return {}

    def _get(self, endpoint: str) -> dict:
        """Make authenticated GET request."""
        url = f"{self.BASE_URL}{endpoint}"
        req = urllib.request.Request(url, headers={
            "Authorization": f"Bearer {self.token}",
            "Notion-Version": self.NOTION_VERSION,
        })
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            log.error(f"Notion API error: {e.code} {e.reason}")
            return {}

    def list_databases(self) -> list:
        """List all databases the integration has access to."""
        result = self._post("/search", {
            "filter": {"property": "object", "value": "database"}
        })
        databases = result.get("results", [])
        return [
            {
                "id": db["id"],
                "title": self._extract_title(db),
                "url": db.get("url", ""),
            }
            for db in databases
        ]

    def _extract_title(self, obj: dict) -> str:
        """Extract title from a Notion object."""
        for t in obj.get("title", []):
            if t.get("plain_text"):
                return t["plain_text"]
        # Try properties for databases
        props = obj.get("properties", {})
        for key, val in props.items():
            if val.get("type") == "title":
                for t in val.get("title", []):
                    if t.get("plain_text"):
                        return t["plain_text"]
        return "Untitled"

    def query_database(self, database_id: str, limit: int = 200) -> list:
        """Query all entries from a Notion database."""
        pages = []
        has_more = True
        start_cursor = None

        while has_more and len(pages) < limit:
            body = {"page_size": min(100, limit - len(pages))}
            if start_cursor:
                body["start_cursor"] = start_cursor

            result = self._post(f"/databases/{database_id}/query", body)
            batch = result.get("results", [])
            pages.extend(batch)
            has_more = result.get("has_more", False)
            start_cursor = result.get("next_cursor")
            time.sleep(0.3)

        return pages

    def get_page_content(self, page_id: str) -> str:
        """Get the full content of a Notion page as plain text."""
        blocks = self._get_blocks(page_id)
        return self._blocks_to_text(blocks)

    def _get_blocks(self, block_id: str) -> list:
        """Recursively get all blocks from a page."""
        result = self._get(f"/blocks/{block_id}/children?page_size=100")
        blocks = result.get("results", [])

        # Recursively get children
        expanded = []
        for block in blocks:
            expanded.append(block)
            if block.get("has_children"):
                children = self._get_blocks(block["id"])
                expanded.extend(children)
            time.sleep(0.1)

        return expanded

    def _blocks_to_text(self, blocks: list) -> str:
        """Convert Notion blocks to plain text."""
        lines = []
        for block in blocks:
            btype = block.get("type", "")
            data = block.get(btype, {})

            # Extract rich text
            rich_texts = data.get("rich_text", [])
            text = " ".join(rt.get("plain_text", "") for rt in rich_texts)

            if btype == "heading_1":
                lines.append(f"\n# {text}")
            elif btype == "heading_2":
                lines.append(f"\n## {text}")
            elif btype == "heading_3":
                lines.append(f"\n### {text}")
            elif btype == "bulleted_list_item":
                lines.append(f"  • {text}")
            elif btype == "numbered_list_item":
                lines.append(f"  1. {text}")
            elif btype == "to_do":
                checked = "x" if data.get("checked") else " "
                lines.append(f"  [{checked}] {text}")
            elif btype == "toggle":
                lines.append(f"▸ {text}")
            elif btype == "code":
                lang = data.get("language", "")
                lines.append(f"```{lang}\n{text}\n```")
            elif btype == "quote":
                lines.append(f"> {text}")
            elif btype == "callout":
                emoji = data.get("icon", {}).get("emoji", "💡")
                lines.append(f"{emoji} {text}")
            elif text:
                lines.append(text)

        return "\n".join(lines)

    def export_for_indexing(self, database_id: str = None) -> dict:
        """Export Notion content in Edith-indexable format."""
        entries = []

        if database_id:
            databases = [{"id": database_id, "title": "specified"}]
        else:
            databases = self.list_databases()

        for db in databases:
            log.info(f"Exporting Notion database: {db['title']}")
            pages = self.query_database(db["id"])

            for page in pages:
                title = self._extract_page_title(page)
                content = self.get_page_content(page["id"])

                entry = {
                    "id": page["id"],
                    "title": title,
                    "database": db["title"],
                    "content": content,
                    "url": page.get("url", ""),
                    "created": page.get("created_time", ""),
                    "last_edited": page.get("last_edited_time", ""),
                    "properties": self._extract_properties(page),
                }
                entries.append(entry)

        output = {
            "entries": entries,
            "stats": {
                "total": len(entries),
                "databases": len(databases),
                "exported_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            }
        }
        output_path = self.output_dir / "notion_export.json"
        output_path.write_text(json.dumps(output, indent=2))
        log.info(f"Exported {len(entries)} pages to {output_path}")

        return output

    def _extract_page_title(self, page: dict) -> str:
        """Extract title from a Notion page."""
        props = page.get("properties", {})
        for key, val in props.items():
            if val.get("type") == "title":
                return " ".join(
                    t.get("plain_text", "") for t in val.get("title", [])
                )
        return "Untitled"

    def _extract_properties(self, page: dict) -> dict:
        """Extract key properties from a Notion page."""
        props = page.get("properties", {})
        extracted = {}
        for key, val in props.items():
            ptype = val.get("type", "")
            if ptype == "rich_text":
                extracted[key] = " ".join(
                    t.get("plain_text", "") for t in val.get("rich_text", [])
                )
            elif ptype == "select":
                sel = val.get("select")
                if sel:
                    extracted[key] = sel.get("name", "")
            elif ptype == "multi_select":
                extracted[key] = [s.get("name", "") for s in val.get("multi_select", [])]
            elif ptype == "date":
                d = val.get("date")
                if d:
                    extracted[key] = d.get("start", "")
            elif ptype == "number":
                extracted[key] = val.get("number")
            elif ptype == "checkbox":
                extracted[key] = val.get("checkbox", False)
            elif ptype == "url":
                extracted[key] = val.get("url", "")
        return extracted

    def to_indexable_text(self, entry: dict) -> str:
        """Convert a Notion page to indexable text."""
        parts = [f"# {entry['title']}"]
        if entry.get("database"):
            parts.append(f"Source: Notion — {entry['database']}")
        if entry.get("properties"):
            for k, v in entry["properties"].items():
                if v:
                    parts.append(f"{k}: {v}")
        if entry.get("content"):
            parts.append(f"\n{entry['content']}")
        return "\n".join(parts)


# ---------------------------------------------------------------------------
# Semantic Scholar Connector (FREE — no auth needed)
# ---------------------------------------------------------------------------

class SemanticScholarConnector:
    """Pull citation graphs, abstracts, and paper metadata from Semantic Scholar.
    
    API: https://api.semanticscholar.org/graph/v1
    Auth: None needed (100 req/5min), or API key for higher limits.
    
    This is the best free source for building citation networks and
    intellectual lineage tracking.
    """

    BASE_URL = "https://api.semanticscholar.org/graph/v1"

    def __init__(self, api_key: str = "", output_dir: Path = None):
        self.api_key = api_key
        self.output_dir = Path(output_dir or "data/semantic_scholar_import")
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def _get(self, endpoint: str, params: dict = None) -> dict:
        """Make GET request to Semantic Scholar API."""
        url = f"{self.BASE_URL}{endpoint}"
        if params:
            query = "&".join(f"{k}={v}" for k, v in params.items())
            url += f"?{query}"

        headers = {}
        if self.api_key:
            headers["x-api-key"] = self.api_key

        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            log.error(f"Semantic Scholar API error: {e.code} {e.reason}")
            return {}

    def search_paper(self, query: str, limit: int = 10) -> list:
        """Search for papers by title/keyword."""
        result = self._get("/paper/search", {
            "query": query,
            "limit": limit,
            "fields": "paperId,title,year,authors,abstract,citationCount,referenceCount,isOpenAccess,fieldsOfStudy",
        })
        return result.get("data", [])

    def get_paper(self, paper_id: str) -> dict:
        """Get full paper details by Semantic Scholar ID, DOI, or ArXiv ID."""
        return self._get(f"/paper/{paper_id}", {
            "fields": "paperId,title,year,authors,abstract,citationCount,"
                      "referenceCount,isOpenAccess,fieldsOfStudy,venue,"
                      "publicationDate,journal,tldr",
        })

    def get_citations(self, paper_id: str, limit: int = 100) -> list:
        """Get papers that CITE this paper (who built on this work)."""
        result = self._get(f"/paper/{paper_id}/citations", {
            "fields": "paperId,title,year,authors,abstract,citationCount,isInfluential",
            "limit": limit,
        })
        return result.get("data", [])

    def get_references(self, paper_id: str, limit: int = 100) -> list:
        """Get papers that this paper REFERENCES (what it builds on)."""
        result = self._get(f"/paper/{paper_id}/references", {
            "fields": "paperId,title,year,authors,abstract,citationCount,isInfluential",
            "limit": limit,
        })
        return result.get("data", [])

    def build_citation_network(self, seed_paper_id: str, depth: int = 1) -> dict:
        """Build a citation network starting from a seed paper.
        
        Returns: {
            nodes: [{id, title, year, authors, citations, ...}],
            edges: [{source, target, type: 'cites'|'cited_by'}],
        }
        """
        nodes = {}
        edges = []
        to_process = [(seed_paper_id, 0)]
        processed = set()

        while to_process:
            paper_id, current_depth = to_process.pop(0)
            if paper_id in processed or current_depth > depth:
                continue
            processed.add(paper_id)

            # Get paper details
            paper = self.get_paper(paper_id)
            if not paper or not paper.get("paperId"):
                continue

            nodes[paper["paperId"]] = {
                "id": paper["paperId"],
                "title": paper.get("title", ""),
                "year": paper.get("year"),
                "authors": [a.get("name", "") for a in paper.get("authors", [])],
                "citation_count": paper.get("citationCount", 0),
                "abstract": paper.get("abstract", ""),
                "venue": paper.get("venue", ""),
                "tldr": paper.get("tldr", {}).get("text", "") if paper.get("tldr") else "",
            }
            time.sleep(1)  # Rate limit

            if current_depth < depth:
                # Get influential citations
                citations = self.get_citations(paper_id, limit=20)
                for c in citations:
                    citing = c.get("citingPaper", {})
                    cid = citing.get("paperId")
                    if cid:
                        edges.append({"source": cid, "target": paper_id, "type": "cites",
                                      "is_influential": c.get("isInfluential", False)})
                        if cid not in processed:
                            to_process.append((cid, current_depth + 1))
                time.sleep(1)

                # Get references
                references = self.get_references(paper_id, limit=20)
                for r in references:
                    cited = r.get("citedPaper", {})
                    rid = cited.get("paperId")
                    if rid:
                        edges.append({"source": paper_id, "target": rid, "type": "cites",
                                      "is_influential": r.get("isInfluential", False)})
                        if rid not in processed:
                            to_process.append((rid, current_depth + 1))
                time.sleep(1)

        network = {
            "nodes": list(nodes.values()),
            "edges": edges,
            "stats": {
                "total_nodes": len(nodes),
                "total_edges": len(edges),
                "seed_paper": seed_paper_id,
                "depth": depth,
                "built_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            }
        }

        output_path = self.output_dir / f"citation_network_{seed_paper_id[:8]}.json"
        output_path.write_text(json.dumps(network, indent=2))
        log.info(f"Built citation network: {len(nodes)} papers, {len(edges)} edges")
        return network

    def enrich_paper_metadata(self, title: str) -> dict:
        """Given a paper title, find rich metadata from Semantic Scholar."""
        results = self.search_paper(title, limit=3)
        if not results:
            return {}
        
        # Find best match
        best = results[0]
        paper = self.get_paper(best["paperId"])
        time.sleep(0.5)
        
        return {
            "s2_id": paper.get("paperId", ""),
            "title": paper.get("title", ""),
            "year": paper.get("year"),
            "authors": [a.get("name", "") for a in paper.get("authors", [])],
            "abstract": paper.get("abstract", ""),
            "citation_count": paper.get("citationCount", 0),
            "reference_count": paper.get("referenceCount", 0),
            "venue": paper.get("venue", ""),
            "fields": paper.get("fieldsOfStudy", []),
            "tldr": paper.get("tldr", {}).get("text", "") if paper.get("tldr") else "",
            "is_open_access": paper.get("isOpenAccess", False),
        }


# ---------------------------------------------------------------------------
# CrossRef Connector (FREE — no auth needed)
# ---------------------------------------------------------------------------

class CrossRefConnector:
    """Look up DOI metadata from CrossRef.
    
    API: https://api.crossref.org
    Auth: None needed (polite pool with mailto).
    
    Great for getting journal names, publisher info, subject areas, and ISSNs.
    """

    BASE_URL = "https://api.crossref.org"

    def __init__(self, mailto: str = "edith-research-assistant@example.com"):
        self.mailto = mailto

    def _get(self, endpoint: str) -> dict:
        url = f"{self.BASE_URL}{endpoint}"
        if "?" in url:
            url += f"&mailto={self.mailto}"
        else:
            url += f"?mailto={self.mailto}"

        req = urllib.request.Request(url, headers={
            "User-Agent": f"Edith/1.0 (mailto:{self.mailto})",
        })
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read().decode())
        except urllib.error.HTTPError as e:
            log.error(f"CrossRef API error: {e.code}")
            return {}

    def lookup_doi(self, doi: str) -> dict:
        """Look up metadata for a DOI."""
        result = self._get(f"/works/{doi}")
        item = result.get("message", {})
        if not item:
            return {}

        return {
            "doi": doi,
            "title": " ".join(item.get("title", [])),
            "authors": [
                f"{a.get('family', '')}, {a.get('given', '')}"
                for a in item.get("author", [])
            ],
            "journal": " ".join(item.get("container-title", [])),
            "publisher": item.get("publisher", ""),
            "year": item.get("published-print", {}).get("date-parts", [[None]])[0][0]
                    or item.get("published-online", {}).get("date-parts", [[None]])[0][0],
            "type": item.get("type", ""),
            "subject": item.get("subject", []),
            "issn": item.get("ISSN", []),
            "citation_count": item.get("is-referenced-by-count", 0),
            "reference_count": item.get("reference-count", 0),
            "url": item.get("URL", ""),
        }

    def search_works(self, query: str, limit: int = 10) -> list:
        """Search CrossRef for works by query string."""
        import urllib.parse
        q = urllib.parse.quote(query)
        result = self._get(f"/works?query={q}&rows={limit}&sort=relevance")
        items = result.get("message", {}).get("items", [])
        return [
            {
                "doi": item.get("DOI", ""),
                "title": " ".join(item.get("title", [])),
                "year": (item.get("published-print", {}).get("date-parts", [[None]])[0][0]
                         or item.get("published-online", {}).get("date-parts", [[None]])[0][0]),
                "journal": " ".join(item.get("container-title", [])),
                "citation_count": item.get("is-referenced-by-count", 0),
            }
            for item in items
        ]


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Edith External Connectors")
    sub = parser.add_subparsers(dest="command")

    # Mendeley
    m = sub.add_parser("mendeley", help="Import from Mendeley")
    m.add_argument("--token", required=True, help="Mendeley OAuth2 access token")
    m.add_argument("--output", default="data/mendeley_import")

    # Notion
    n = sub.add_parser("notion", help="Import from Notion")
    n.add_argument("--token", required=True, help="Notion integration token")
    n.add_argument("--database-id", help="Specific database ID (optional)")
    n.add_argument("--output", default="data/notion_import")

    # Semantic Scholar
    s = sub.add_parser("semantic-scholar", help="Build citation networks")
    s.add_argument("--paper-id", help="Paper ID (S2 ID, DOI, or ArXiv ID)")
    s.add_argument("--search", help="Search for a paper by title")
    s.add_argument("--depth", type=int, default=1, help="Citation network depth")
    s.add_argument("--api-key", default="", help="Optional API key for higher limits")
    s.add_argument("--output", default="data/semantic_scholar_import")

    # CrossRef
    cr = sub.add_parser("crossref", help="Look up DOI metadata")
    cr.add_argument("--doi", help="DOI to look up")
    cr.add_argument("--search", help="Search for papers by title")

    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO)

    if args.command == "mendeley":
        conn = MendeleyConnector(args.token, Path(args.output))
        result = conn.export_for_indexing()
        print(f"✅ Exported {result['stats']['total']} papers "
              f"({result['stats']['with_annotations']} with annotations)")

    elif args.command == "notion":
        conn = NotionConnector(args.token, Path(args.output))
        result = conn.export_for_indexing(args.database_id)
        print(f"✅ Exported {result['stats']['total']} pages "
              f"from {result['stats']['databases']} databases")

    elif args.command == "semantic-scholar":
        conn = SemanticScholarConnector(args.api_key, Path(args.output))
        if args.search:
            results = conn.search_paper(args.search)
            for r in results[:5]:
                print(f"  [{r.get('year', '??')}] {r.get('title', '?')} "
                      f"(cited: {r.get('citationCount', 0)}, ID: {r.get('paperId', '')[:12]})")
        elif args.paper_id:
            network = conn.build_citation_network(args.paper_id, args.depth)
            print(f"✅ Built citation network: {network['stats']['total_nodes']} papers, "
                  f"{network['stats']['total_edges']} edges")

    elif args.command == "crossref":
        conn = CrossRefConnector()
        if args.doi:
            info = conn.lookup_doi(args.doi)
            print(json.dumps(info, indent=2))
        elif args.search:
            results = conn.search_works(args.search)
            for r in results:
                print(f"  [{r.get('year', '??')}] {r.get('title', '?')} "
                      f"— {r.get('journal', '?')} (cited: {r.get('citation_count', 0)})")

