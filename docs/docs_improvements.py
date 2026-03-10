#!/usr/bin/env python3
"""
Compliance & Documentation Improvements Module
=================================================
  15.1-15.10: API reference, ADRs, runbooks, changelog, contributing guide,
  data flow diagrams, privacy impact, license, threat model, onboarding
"""

from __future__ import annotations
import json, os, time, re
from pathlib import Path
from typing import Optional


# 15.1 Auto-Generated API Reference
def generate_api_reference(routes: list[dict]) -> str:
    """Generate API reference documentation from route definitions."""
    md = "# Edith API Reference\n\n"
    md += f"_Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}_\n\n"
    md += "## Base URL\n\n`https://localhost:8443/api/v1`\n\n---\n\n"
    for route in routes:
        method = route.get("method", "GET").upper()
        path = route.get("path", "")
        desc = route.get("description", "")
        md += f"### `{method} {path}`\n\n{desc}\n\n"
        if route.get("params"):
            md += "**Parameters:**\n\n| Name | Type | Required | Description |\n|------|------|----------|-------------|\n"
            for param in route["params"]:
                md += f"| `{param['name']}` | {param.get('type', 'string')} | {param.get('required', False)} | {param.get('desc', '')} |\n"
            md += "\n"
        if route.get("response"):
            md += f"**Response:** `{route['response']}`\n\n"
        md += "---\n\n"
    return md


# 15.2 Architecture Decision Records
ADR_TEMPLATE = """# ADR-{number}: {title}

**Status:** {status}
**Date:** {date}
**Authors:** {authors}

## Context

{context}

## Decision

{decision}

## Consequences

{consequences}
"""

def create_adr(number: int, title: str, context: str, decision: str,
               consequences: str, authors: str = "Edith Team") -> str:
    return ADR_TEMPLATE.format(
        number=f"{number:04d}", title=title, status="Accepted",
        date=time.strftime("%Y-%m-%d"), authors=authors,
        context=context, decision=decision, consequences=consequences,
    )


# 15.3 Runbook
RUNBOOK_TEMPLATE = """# Edith Operations Runbook

## Common Operations

### Starting the Server
```bash
cd /path/to/edith
python server/main.py
```

### Re-indexing Documents
```bash
python chroma_index.py
```

### Running Evaluations
```bash
python pipelines/eval_pipeline.py
```

## Troubleshooting

### Server Won't Start
1. Check `.env` file exists and has required keys
2. Verify ChromaDB directory exists: `ls $EDITH_CHROMA_DIR`
3. Check port 8443 is not in use: `lsof -i :8443`

### Indexing Fails
1. Check OCR dependencies: `which tesseract`
2. Verify disk space: `df -h`
3. Check checkpoint file: `ls ~/.edith/edith_index_checkpoint.json`
4. Clear checkpoint and retry: `rm ~/.edith/edith_index_checkpoint.json`

### High Memory Usage
1. Reduce batch size: `export EDITH_GEMINI_BATCH_SIZE=10`
2. Limit OCR pages: `export EDITH_OCR_MAX_PAGES=5`
3. Reduce embedding model size

### API Rate Limiting
1. Check rate limit headers in response
2. Wait and retry with exponential backoff
3. Consider using a local model (Ollama) for development
"""


# 15.4 Changelog Generator
def generate_changelog(commits: list[dict]) -> str:
    """Generate CHANGELOG.md from commit data."""
    md = "# Changelog\n\nAll notable changes to Edith.\n\n"
    by_version = {}
    for commit in commits:
        version = commit.get("version", "Unreleased")
        if version not in by_version:
            by_version[version] = {"added": [], "changed": [], "fixed": [], "removed": []}
        msg = commit.get("message", "")
        if msg.lower().startswith("add"):
            by_version[version]["added"].append(msg)
        elif msg.lower().startswith("fix"):
            by_version[version]["fixed"].append(msg)
        elif msg.lower().startswith("remove"):
            by_version[version]["removed"].append(msg)
        else:
            by_version[version]["changed"].append(msg)
    for version, sections in by_version.items():
        md += f"## [{version}]\n\n"
        for section, items in sections.items():
            if items:
                md += f"### {section.capitalize()}\n"
                for item in items:
                    md += f"- {item}\n"
                md += "\n"
    return md


# 15.5 Contributing Guide
CONTRIBUTING_GUIDE = """# Contributing to Edith

## Getting Started

1. Clone the repository
2. Install dependencies: `pip install -r requirements.txt`
3. Copy `.env.example` to `.env` and configure
4. Run tests: `pytest tests/`

## Development Workflow

1. Create a feature branch: `git checkout -b feature/your-feature`
2. Make changes with tests
3. Run linting: `ruff check . && black --check .`
4. Submit a PR with clear description

## Code Style

- Python: Follow PEP 8, use type hints, docstrings for public functions
- JavaScript: ESLint + Prettier
- Commits: Use conventional commits (feat:, fix:, docs:, etc.)

## Architecture

- `server/` — FastAPI backend
- `renderer/` — React frontend
- `electron/` — Desktop shell
- `pipelines/` — Data processing and training
- `scripts/` — Utility scripts

## Testing

- Unit tests: `pytest tests/unit/`
- Integration tests: `pytest tests/integration/`
- Eval suite: `python pipelines/eval_pipeline.py`
"""


# 15.6 Data Flow Diagrams (Mermaid)
DATA_FLOW_DIAGRAM = """```mermaid
graph TD
    A[User Query] --> B[FastAPI Server]
    B --> C{Retrieval Engine}
    C --> D[ChromaDB Vector Search]
    C --> E[BM25 Sparse Search]
    C --> F[HyDE Hypothetical Doc]
    D --> G[Reranker]
    E --> G
    F --> G
    G --> H[Context Assembly]
    H --> I{Model Router}
    I --> J[Gemini Flash]
    I --> K[GPT-4o Fine-tuned]
    I --> L[Ollama Local]
    J --> M[Response + Citations]
    K --> M
    L --> M
    M --> N[Hallucination Gate]
    N --> O[User Response]
```"""


# 15.7 Privacy Impact Assessment
PRIVACY_IMPACT = """# Privacy Impact Assessment — Edith

## Data Collected
- User queries and conversation history (stored locally)
- Document content for indexing (stored in ChromaDB locally)
- API usage telemetry (stored locally in JSONL files)

## Data NOT Collected
- No data is sent to third parties except API providers (OpenAI, Google)
- No user tracking or analytics beyond local telemetry
- No personally identifiable information is stored unless in user documents

## Data Processing
- Queries are sent to OpenAI/Google for model inference (per their privacy policies)
- Embeddings are generated via API calls (text content is transmitted)
- All index data is stored locally on the user's machine

## Data Retention
- Conversation history: Until manually deleted
- Index data: Until re-indexed or manually cleared
- Telemetry logs: Rolling 90-day retention

## User Rights
- Full data portability (all data is local files)
- Right to deletion (clear ChromaDB, delete conversation files)
- No data sharing without explicit action
"""


# 15.8 License
MIT_LICENSE = """MIT License

Copyright (c) 2024-2026 Edith Research Assistant

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""


# 15.9 Threat Model
THREAT_MODEL = """# Threat Model — Edith

## Assets
1. User research documents and papers
2. API keys (OpenAI, Google, institutional)
3. Conversation history and memory
4. Model fine-tuning data
5. ChromaDB index data

## Threat Vectors

### T1: Prompt Injection
- **Risk:** High | **Impact:** Medium
- **Mitigation:** Prompt guard, canary testing, output filtering

### T2: API Key Exposure
- **Risk:** Medium | **Impact:** High
- **Mitigation:** macOS Keychain storage, .gitignore, rotation policy

### T3: Data Exfiltration via Model
- **Risk:** Low | **Impact:** High
- **Mitigation:** CSP headers, output filtering, local processing option

### T4: Unauthorized Access
- **Risk:** Medium | **Impact:** Medium
- **Mitigation:** JWT auth, session management, RBAC, rate limiting

### T5: Supply Chain Attack
- **Risk:** Low | **Impact:** High
- **Mitigation:** Dependency pinning, Dependabot, lock files

### T6: Local File System Access
- **Risk:** Low | **Impact:** Medium
- **Mitigation:** Electron sandboxing, path validation, input sanitization
"""


# 15.10 User Onboarding
ONBOARDING_GUIDE = """# Getting Started with Edith

## Quick Start

1. **Launch Edith** — Open the application from your Applications folder
2. **Set Your Drive** — Point Edith to your research documents folder
3. **Index** — Click "Index Library" to scan your documents (first time takes ~5 min)
4. **Chat!** — Ask questions about your research papers

## Key Features

| Feature | How to Access | Description |
|---------|--------------|-------------|
| Chat | Main panel | Ask research questions with source citations |
| Library | Sidebar → Library | Browse and search indexed documents |
| Memory | Settings → Memory | View and manage conversation context |
| Export | Chat → Export button | Save conversations as Markdown/JSON |

## Tips

- **Be specific** — "What methods does Smith 2023 use for forecasting?" works better than "tell me about forecasting"
- **Use the library** — Browse your indexed documents to see what Edith knows
- **Check citations** — Click on [Source] links to verify claims
- **Keyboard shortcuts** — Cmd+Shift+E to toggle, Cmd+Shift+C for quick chat
"""


def generate_all_docs(docs_dir: Path):
    """Generate all compliance and documentation files."""
    docs_dir.mkdir(parents=True, exist_ok=True)
    files = {
        "RUNBOOK.md": RUNBOOK_TEMPLATE,
        "CONTRIBUTING.md": CONTRIBUTING_GUIDE,
        "DATA_FLOW.md": DATA_FLOW_DIAGRAM,
        "PRIVACY.md": PRIVACY_IMPACT,
        "LICENSE": MIT_LICENSE,
        "THREAT_MODEL.md": THREAT_MODEL,
        "ONBOARDING.md": ONBOARDING_GUIDE,
    }
    for filename, content in files.items():
        (docs_dir / filename).write_text(content)
    return list(files.keys())
