#!/usr/bin/env python3
"""
Infrastructure & Scripts Improvements Module
===============================================
  14.1-14.10: Unified CLI, Docker config, CI/CD, log aggregation,
  hierarchical config, backup verification, dependency pinning,
  script docs, health checks, Infrastructure as Code
"""

from __future__ import annotations
import json, os, time, hashlib, subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


# 14.1 Unified CLI
CLI_COMMANDS = {
    "index": {"script": "chroma_index.py", "description": "Run document indexing"},
    "serve": {"script": "server/main.py", "description": "Start the API server"},
    "eval": {"script": "pipelines/eval_pipeline.py", "description": "Run evaluation suite"},
    "train": {"script": "pipelines/training_pipeline.py", "description": "Train/fine-tune models"},
    "backup": {"script": "scripts/backup.sh", "description": "Backup data and configs"},
    "health": {"script": None, "description": "Run health checks"},
    "audit": {"script": None, "description": "Run security audit"},
}

def generate_cli_script() -> str:
    """Generate the unified `edith` CLI entry point."""
    return '''#!/usr/bin/env python3
"""Edith CLI — unified command interface."""
import argparse, sys, subprocess, os

COMMANDS = ''' + json.dumps(CLI_COMMANDS, indent=4) + '''

def main():
    parser = argparse.ArgumentParser(prog="edith", description="Edith Research Assistant CLI")
    subparsers = parser.add_subparsers(dest="command")
    for cmd, info in COMMANDS.items():
        subparsers.add_parser(cmd, help=info["description"])
    args = parser.parse_args()
    if not args.command:
        parser.print_help()
        return
    cmd_info = COMMANDS.get(args.command)
    if cmd_info and cmd_info.get("script"):
        subprocess.run([sys.executable, cmd_info["script"]], cwd=os.path.dirname(__file__))
    else:
        print(f"Command '{args.command}' not yet implemented")

if __name__ == "__main__":
    main()
'''


# 14.2 Docker Configuration
def generate_dockerfile() -> str:
    return """FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
ENV PYTHONUNBUFFERED=1
CMD ["uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8000"]
"""

def generate_docker_compose() -> str:
    return """version: '3.8'
services:
  edith-server:
    build: .
    ports:
      - "8000:8000"
    volumes:
      - ./data:/app/data
      - edith-chroma:/app/chroma_data
    env_file: .env
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
volumes:
  edith-chroma:
"""


# 14.3 CI/CD Pipeline
def generate_github_actions() -> str:
    return """name: Edith CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: pip install -r requirements.txt
      - run: python -m pytest tests/ -v --tb=short
      - run: python -m ruff check .
  eval:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: pip install -r requirements.txt
      - run: python pipelines/eval_pipeline.py --ci
"""


# 14.4 Log Aggregation
class LogAggregator:
    """Aggregate logs from multiple components."""
    def __init__(self, log_dir: Path = None):
        self.dir = log_dir or Path("logs")
        self.entries: list[dict] = []
    def collect(self, component: str, level: str, message: str, **kwargs):
        self.entries.append({
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "component": component, "level": level, "message": message, **kwargs,
        })
    def search(self, query: str = "", level: str = "", component: str = "") -> list[dict]:
        results = self.entries
        if query:
            results = [e for e in results if query.lower() in e.get("message", "").lower()]
        if level:
            results = [e for e in results if e.get("level") == level]
        if component:
            results = [e for e in results if e.get("component") == component]
        return results[-100:]


# 14.5 Hierarchical Configuration
class HierarchicalConfig:
    """Load config from defaults → file → env → CLI args."""
    def __init__(self, defaults: dict = None):
        self.config = dict(defaults or {})
    def load_file(self, path: Path):
        if path.exists():
            data = json.loads(path.read_text())
            self.config.update(data)
    def load_env(self, prefix: str = "EDITH_"):
        for key, value in os.environ.items():
            if key.startswith(prefix):
                config_key = key[len(prefix):].lower()
                self.config[config_key] = value
    def load_args(self, args: dict):
        for k, v in args.items():
            if v is not None:
                self.config[k] = v
    def get(self, key: str, default=None):
        return self.config.get(key, default)


# 14.6 Backup Verification
def verify_backup(backup_path: Path, expected_files: list[str] = None) -> dict:
    """Verify backup integrity."""
    if not backup_path.exists():
        return {"valid": False, "error": "Backup path does not exist"}
    files = list(backup_path.rglob("*")) if backup_path.is_dir() else [backup_path]
    total_size = sum(f.stat().st_size for f in files if f.is_file())
    return {
        "valid": total_size > 0,
        "file_count": len(files),
        "total_size_mb": round(total_size / 1048576, 1),
        "path": str(backup_path),
    }


# 14.7 Dependency Pinning
def check_dependencies(requirements_file: Path) -> dict:
    """Check if all dependencies are pinned."""
    if not requirements_file.exists():
        return {"error": "requirements.txt not found"}
    lines = requirements_file.read_text().strip().split("\n")
    unpinned = [l for l in lines if l.strip() and not l.startswith("#")
                and "==" not in l and ">=" not in l and "<=" not in l]
    return {
        "total": len([l for l in lines if l.strip() and not l.startswith("#")]),
        "unpinned": unpinned,
        "fully_pinned": len(unpinned) == 0,
    }


# 14.8 Script Documentation
def generate_scripts_readme(scripts_dir: Path) -> str:
    """Auto-generate README.md for the scripts directory."""
    md = "# Scripts Directory\n\n"
    md += f"_Auto-generated: {time.strftime('%Y-%m-%d')}_\n\n"
    md += "| Script | Description | Usage |\n|--------|-------------|-------|\n"
    for script in sorted(scripts_dir.glob("*")):
        if script.is_file() and not script.name.startswith("."):
            first_line = ""
            try:
                with open(script) as f:
                    for line in f:
                        if line.startswith("#") and not line.startswith("#!"):
                            first_line = line.lstrip("# ").strip()
                            break
            except Exception:
                pass
            md += f"| `{script.name}` | {first_line} | `./{script.name}` |\n"
    return md


# 14.9 Scheduled Health Checks
class ScheduledHealthCheck:
    """Run periodic health checks."""
    def __init__(self, interval_seconds: int = 300):
        self.interval = interval_seconds
        self.last_check = 0.0
        self.history: list[dict] = []
    def should_run(self) -> bool:
        return time.time() - self.last_check >= self.interval
    def run(self, check_fn) -> dict:
        self.last_check = time.time()
        try:
            result = check_fn()
            self.history.append({"timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"), "status": "ok", **result})
        except Exception as e:
            self.history.append({"timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"), "status": "error", "error": str(e)})
        return self.history[-1]


# 14.10 Infrastructure as Code (Terraform stub)
def generate_terraform_config() -> str:
    return """# Edith Infrastructure Configuration
terraform {
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}

resource "aws_s3_bucket" "edith_data" {
  bucket = "edith-research-data"
  tags   = { Project = "Edith", Environment = "production" }
}

resource "aws_s3_bucket_versioning" "edith_data" {
  bucket = aws_s3_bucket.edith_data.id
  versioning_configuration { status = "Enabled" }
}
"""
