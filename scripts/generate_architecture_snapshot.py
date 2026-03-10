#!/usr/bin/env python3
"""Generate a lightweight architecture snapshot (source + route stats)."""

from __future__ import annotations

import argparse
import json
import os
import tempfile
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

SOURCE_EXTS = {
    ".py", ".ts", ".tsx", ".js", ".jsx", ".css", ".scss", ".html", ".toml", ".yml", ".yaml",
}
SOURCE_AREAS = {
    "server", "renderer", "scripts", "tests", "pipelines", "edith", "electron", "bin",
}
SKIP_DIRS = {
    ".git", ".venv", "node_modules", "dist", "build", "__pycache__", ".pytest_cache", ".ruff_cache",
    # Exclude packaged vendor/runtime payloads so architecture stats reflect source,
    # not bundled Python internals from Electron extra resources.
    "_internal", "extraResources",
}


def iter_source_files(root: Path):
    for path in root.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        if not rel.parts or rel.parts[0] not in SOURCE_AREAS:
            continue
        if any(part in SKIP_DIRS for part in rel.parts):
            continue
        if path.suffix.lower() not in SOURCE_EXTS:
            continue
        yield path


def gather_source_stats(root: Path) -> dict:
    totals = {
        "files": 0,
        "lines": 0,
        "by_area": defaultdict(lambda: {"files": 0, "lines": 0}),
        "by_ext": Counter(),
    }

    for path in iter_source_files(root):
        rel = path.relative_to(root)
        area = rel.parts[0] if rel.parts else "."
        try:
            lines = sum(1 for _ in path.open("r", encoding="utf-8", errors="ignore"))
        except Exception:
            continue

        totals["files"] += 1
        totals["lines"] += lines
        totals["by_area"][area]["files"] += 1
        totals["by_area"][area]["lines"] += lines
        totals["by_ext"][path.suffix.lower()] += 1

    return {
        "files": totals["files"],
        "lines": totals["lines"],
        "by_area": dict(sorted(totals["by_area"].items())),
        "by_ext": dict(sorted(totals["by_ext"].items())),
    }


def gather_route_stats(root: Path) -> dict:
    os.environ.setdefault("EDITH_DISABLE_AUTH", "1")
    os.environ.setdefault("EDITH_APP_MODE", "development")
    os.environ.setdefault("EDITH_ENV", "development")
    os.environ.setdefault("EDITH_LOG_DIR", tempfile.mkdtemp(prefix="edith-arch-logs-"))

    import sys

    sys.path.insert(0, str(root))
    from server.main import app  # pylint: disable=import-error

    methods = Counter()
    routes = []
    for route in app.routes:
        path = getattr(route, "path", None)
        route_methods = sorted(getattr(route, "methods", []) or [])
        if not path:
            continue
        routes.append({"path": path, "methods": route_methods})
        for method in route_methods:
            methods[method] += 1

    return {
        "total_routes": len(routes),
        "methods": dict(sorted(methods.items())),
        "sample": sorted(routes, key=lambda r: r["path"])[:50],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT / "docs" / "architecture_snapshot.json",
        help="Output JSON path",
    )
    args = parser.parse_args()

    source = gather_source_stats(ROOT)
    route_stats = gather_route_stats(ROOT)

    snapshot = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "root": str(ROOT),
        "source": source,
        "routes": route_stats,
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(snapshot, indent=2))
    print(f"Wrote architecture snapshot: {args.out}")
    print(f"Source files: {source['files']} | Source lines: {source['lines']} | Routes: {route_stats['total_routes']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
