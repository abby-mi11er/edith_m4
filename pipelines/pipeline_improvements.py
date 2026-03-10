#!/usr/bin/env python3
"""
Data Pipelines Improvements Module
=====================================
Enhancements for pipelines:
  12.1-12.10: DAG orchestration, idempotency, monitoring, schema validation,
  configurable extraction, batch progress, lineage, versioned outputs,
  parallel processing, fixture testing
"""

from __future__ import annotations
import hashlib, json, os, time
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional, Callable, Any
from concurrent.futures import ThreadPoolExecutor, as_completed


# 12.1 Pipeline DAG Orchestration
@dataclass
class PipelineStep:
    """A single step in a pipeline DAG."""
    name: str
    fn: Optional[Callable] = None
    depends_on: list[str] = field(default_factory=list)
    status: str = "pending"  # pending, running, completed, failed
    result: Any = None
    duration_ms: float = 0.0

class PipelineDAG:
    """Simple DAG-based pipeline orchestrator."""
    def __init__(self, name: str = ""):
        self.name = name
        self.steps: dict[str, PipelineStep] = {}
    def add_step(self, name: str, fn: Callable, depends_on: list[str] = None):
        self.steps[name] = PipelineStep(name=name, fn=fn, depends_on=depends_on or [])
    def _ready(self) -> list[str]:
        return [
            name for name, step in self.steps.items()
            if step.status == "pending"
            and all(self.steps[d].status == "completed" for d in step.depends_on)
        ]
    def run(self, context: dict = None) -> dict:
        ctx = context or {}
        while True:
            ready = self._ready()
            if not ready:
                break
            for name in ready:
                step = self.steps[name]
                step.status = "running"
                start = time.time()
                try:
                    step.result = step.fn(ctx) if step.fn else None
                    step.status = "completed"
                except Exception as e:
                    step.status = "failed"
                    step.result = str(e)
                step.duration_ms = (time.time() - start) * 1000
        return {name: {"status": s.status, "duration_ms": round(s.duration_ms, 1)} for name, s in self.steps.items()}


# 12.2 Idempotent Pipeline Steps
class IdempotencyTracker:
    """Track step execution to ensure idempotency."""
    def __init__(self, state_path: Path = None):
        self.path = state_path
        self.executed: dict[str, dict] = {}
    def _key(self, step: str, input_hash: str) -> str:
        return f"{step}:{input_hash}"
    def was_executed(self, step: str, input_hash: str) -> bool:
        return self._key(step, input_hash) in self.executed
    def mark_executed(self, step: str, input_hash: str, result_hash: str = ""):
        self.executed[self._key(step, input_hash)] = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "result_hash": result_hash,
        }


# 12.3 Pipeline Monitoring
class PipelineMonitor:
    """Monitor pipeline execution in real-time."""
    def __init__(self):
        self.runs: list[dict] = []
        self.current: Optional[dict] = None
    def start_run(self, pipeline_name: str):
        self.current = {
            "pipeline": pipeline_name, "start": time.time(),
            "steps": {}, "status": "running",
        }
    def update_step(self, step: str, status: str, details: str = ""):
        if self.current:
            self.current["steps"][step] = {"status": status, "details": details, "timestamp": time.time()}
    def end_run(self, status: str = "completed"):
        if self.current:
            self.current["status"] = status
            self.current["duration_s"] = round(time.time() - self.current["start"], 1)
            self.runs.append(self.current)
            self.current = None


# 12.4 Schema Validation
def validate_schema(data: dict, schema: dict) -> dict:
    """Validate data against a simple schema."""
    errors = []
    for field_name, field_type in schema.items():
        if field_name not in data:
            errors.append(f"Missing field: {field_name}")
        elif not isinstance(data[field_name], field_type):
            errors.append(f"Type mismatch: {field_name} expected {field_type.__name__}")
    return {"valid": len(errors) == 0, "errors": errors}


# 12.5 Configurable Extraction
EXTRACTION_CONFIGS = {
    "academic": {"extract_abstract": True, "extract_refs": True, "extract_tables": True, "max_pages": 50},
    "legal": {"extract_dates": True, "extract_parties": True, "redact_pii": True, "max_pages": 200},
    "general": {"extract_abstract": False, "extract_refs": False, "max_pages": 100},
}

def get_extraction_config(doc_type: str) -> dict:
    return EXTRACTION_CONFIGS.get(doc_type, EXTRACTION_CONFIGS["general"])


# 12.6 Batch Processing with Progress
def batch_process(items: list, process_fn: Callable, batch_size: int = 50,
                  progress_fn: Callable = None) -> list:
    """Process items in batches with progress reporting."""
    results = []
    total = len(items)
    for i in range(0, total, batch_size):
        batch = items[i:i + batch_size]
        for item in batch:
            try:
                results.append(process_fn(item))
            except Exception as e:
                results.append({"error": str(e)})
        if progress_fn:
            progress_fn(min(i + batch_size, total), total)
    return results


# 12.7 Data Lineage
@dataclass
class LineageRecord:
    input_files: list[str] = field(default_factory=list)
    output_files: list[str] = field(default_factory=list)
    transform: str = ""
    timestamp: str = field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%S"))

class LineageTracker:
    def __init__(self):
        self.records: list[LineageRecord] = []
    def record(self, inputs: list[str], outputs: list[str], transform: str):
        self.records.append(LineageRecord(input_files=inputs, output_files=outputs, transform=transform))
    def trace(self, output_file: str) -> list[LineageRecord]:
        return [r for r in self.records if output_file in r.output_files]


# 12.8 Versioned Artifact Outputs
class VersionedOutput:
    """Version pipeline outputs for reproducibility."""
    def __init__(self, output_dir: Path):
        self.dir = output_dir
    def save(self, name: str, data: Any, version: str = "") -> Path:
        version = version or time.strftime("%Y%m%d_%H%M%S")
        path = self.dir / f"{name}_v{version}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "w") as f:
            json.dump(data, f, indent=2)
        return path
    def latest(self, name: str) -> Optional[Path]:
        matches = sorted(self.dir.glob(f"{name}_v*.json"), reverse=True)
        return matches[0] if matches else None


# 12.9 Parallel Document Processing
def parallel_process(items: list, process_fn: Callable, max_workers: int = 4) -> list:
    """Process items in parallel using a thread pool."""
    results = [None] * len(items)
    with ThreadPoolExecutor(max_workers=max_workers) as executor:
        future_to_idx = {executor.submit(process_fn, item): i for i, item in enumerate(items)}
        for future in as_completed(future_to_idx):
            idx = future_to_idx[future]
            try:
                results[idx] = future.result()
            except Exception as e:
                results[idx] = {"error": str(e)}
    return results


# 12.10 Pipeline Testing with Fixtures
class PipelineTestFixture:
    """Create test fixtures for pipeline testing."""
    def __init__(self, fixture_dir: Path = None):
        self.dir = fixture_dir or Path("tests/fixtures/pipelines")
    def create_fixture(self, name: str, input_data: Any, expected_output: Any):
        self.dir.mkdir(parents=True, exist_ok=True)
        fixture = {"input": input_data, "expected": expected_output, "created": time.strftime("%Y-%m-%d")}
        (self.dir / f"{name}.json").write_text(json.dumps(fixture, indent=2))
    def load_fixture(self, name: str) -> Optional[dict]:
        path = self.dir / f"{name}.json"
        if path.exists():
            return json.loads(path.read_text())
        return None
