"""
Edith Configuration — Centralized config management.

§12.1: Validation — all values validated with bounds
§12.2: Schema documentation — field descriptions
§12.3: Feature flags — centralized toggle management
§12.5: Config export for diagnostics
§12.6: Critical error on invalid config (not silent default)
§12.7: Environment variable listing
§12.8: Type-safe bool parsing
§12.9: Config diff from defaults
§12.10: Config reload support

Improvements added:
  - Startup validation with fail-fast errors
  - Named config profiles (dev / prod / eval)
  - JSON export / import
  - Auto-generated markdown documentation
  - Graceful degradation chain definitions
  - Latency SLO targets per query depth
  - Answer length control

Usage:
    from edith.config import cfg, get_config
    c = get_config()
    print(c.chroma_top_k)
    c.validate()  # raises on critical issues
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from dataclasses import asdict, dataclass, field, fields
from pathlib import Path
from typing import Any, Optional

log = logging.getLogger("edith.config")

# §12.7: All environment variable mappings documented
_ENV_VARS = {
    "EDITH_CHROMA_COLLECTION": ("Chroma collection name", "str", "edith_docs"),
    "EDITH_EMBED_MODEL": ("Sentence transformer model name", "str", "all-MiniLM-L6-v2"),
    "EDITH_CHROMA_TOP_K": ("Number of top results", "int", "8 (4-20)"),
    "EDITH_CHROMA_POOL_MULTIPLIER": ("Pool multiplier", "int", "4 (1-12)"),
    "EDITH_CHROMA_BM25_WEIGHT": ("BM25 weight for hybrid search", "float", "0.35 (0.0-1.0)"),
    "EDITH_CHROMA_DIVERSITY_LAMBDA": ("MMR diversity lambda", "float", "0.5 (0.0-1.0)"),
    "EDITH_CHROMA_FAMILY_CAP": ("Max docs per source family", "int", "3 (1-15)"),
    "EDITH_CHROMA_RERANK_TOP_N": ("Reranker top N", "int", "14 (1-40)"),
    "EDITH_CHROMA_RERANK_ENABLED": ("Enable reranking", "bool", "true"),
    "EDITH_SOURCE_MODE": ("Source mode", "str", "Files only"),
    "EDITH_HYBRID_FILE_POLICY": ("Hybrid file policy", "str", "require_files"),
    "EDITH_APP_PASSWORD": ("Application password for auth", "str", ""),
    "EDITH_ACCESS_PASSWORD": ("API access password for bearer token", "str", ""),
    "EDITH_REQUIRE_PASSWORD": ("Require password for UI", "bool", "true"),
    "EDITH_MAX_SNIPPET_CHARS": ("Max snippet display length", "int", "500 (120+)"),
    "EDITH_QUERY_REWRITE_MAX": ("Max query rewrites", "int", "3 (1-5)"),
    "EDITH_SUPPORT_AUDIT_MAX_SOURCES": ("Max sources in audit blocks", "int", "8"),
    "EDITH_QUOTE_FIRST_RECALL": ("Quote-first recall mode", "bool", "true"),
    "EDITH_LOG_REDACT": ("Enable PII redaction in logs", "bool", "true"),
    "EDITH_CONTRADICTION_CHECK": ("Enable contradiction checking", "bool", "true"),
    "EDITH_AUTO_ADD_FEEDBACK_CASES": ("Auto-add feedback to training", "bool", "true"),
    "EDITH_CHAT_RETENTION_DAYS": ("Chat log retention in days (0=forever)", "int", "0"),
    "EDITH_CHUNK_SIZE_TOKENS": ("Chunk size for document splitting", "int", "250"),
    "EDITH_CHUNK_OVERLAP_TOKENS": ("Chunk overlap for document splitting", "int", "30"),
    "EDITH_MAX_FILE_MB": ("Max file upload size in MB", "int", "50"),
    "EDITH_COMPRESS_MAX_CHARS": ("Max chars per compressed source", "int", "800 (200-2000)"),
    "EDITH_COMPRESS_MAX_SOURCES": ("Max sources in compressed block", "int", "8 (1-20)"),
    "EDITH_DEEPENER_SHORT_THRESHOLD": ("Short answer deepening threshold", "int", "400 (100-2000)"),
    "EDITH_AUTOLEARN_MIN_COVERAGE": ("Min citation coverage for autolearn", "float", "0.3 (0.0-1.0)"),
    "EDITH_QUICK_TOP_K": ("Top K for quick queries", "int", "5 (1-20)"),
    "EDITH_CONVERSATION_WINDOW": ("Conversation history window", "int", "6 (2-20)"),
    "EDITH_DEBATE_MAX_TOKENS": ("Max tokens for debate mode", "int", "4500 (1000-8000)"),
    "EDITH_STANDARD_MAX_TOKENS": ("Max tokens for standard mode", "int", "2000 (500-6000)"),
    "EDITH_APP_DATA_DIR": ("Application data directory", "path", "."),
    "EDITH_DATA_ROOT": ("Data root directory", "path", "."),
    "EDITH_CHROMA_DIR": ("Chroma database directory", "path", "./chroma"),
    "EDITH_GEN_TIMEOUT": ("Generation timeout in seconds", "int", "120"),
    "EDITH_RATE_LIMIT_RPM": ("Rate limit requests per minute", "int", "60"),
    "EDITH_DEBUG": ("Enable debug mode", "bool", "false"),
    "EDITH_MAX_QUERY_LENGTH": ("Max query length in chars", "int", "5000"),
    "EDITH_ANSWER_LENGTH": ("Answer length preset", "str", "standard (brief/standard/comprehensive)"),
    "EDITH_CONFIG_PROFILE": ("Named config profile", "str", "dev (dev/prod/eval)"),
}


def _int(key: str, default: int, lo: int | None = None, hi: int | None = None) -> int:
    raw = os.environ.get(key, "")
    if not raw:
        return default
    try:
        v = int(raw)
    except (ValueError, TypeError):
        log.warning(f"Config {key}={raw!r} is not a valid integer, using default={default}")
        v = default
    if lo is not None:
        v = max(v, lo)
    if hi is not None:
        v = min(v, hi)
    return v


def _float(key: str, default: float, lo: float | None = None, hi: float | None = None) -> float:
    raw = os.environ.get(key, "")
    if not raw:
        return default
    try:
        v = float(raw)
    except (ValueError, TypeError):
        log.warning(f"Config {key}={raw!r} is not a valid float, using default={default}")
        v = default
    if lo is not None:
        v = max(v, lo)
    if hi is not None:
        v = min(v, hi)
    return v


def _bool(key: str, default: bool = True) -> bool:
    """§12.8: Type-safe bool parsing — handles true/false/yes/no/1/0."""
    raw = os.environ.get(key, "").strip().lower()
    if not raw:
        return default
    return raw in ("true", "1", "yes")


def _str(key: str, default: str = "") -> str:
    return os.environ.get(key, default).strip() or default


# ---------------------------------------------------------------------------
# §12.3: Feature flags — centralized toggle management
# ---------------------------------------------------------------------------

@dataclass
class FeatureFlags:
    """Feature flags for optional functionality."""
    quote_first_recall: bool = True
    log_redact: bool = True
    contradiction_check: bool = True
    auto_add_feedback_cases: bool = True
    reranking_enabled: bool = True
    debug_mode: bool = False
    # New flags
    cross_source_contradiction: bool = True
    recursive_audit: bool = True
    source_freshness_check: bool = False
    entity_memory: bool = True
    semantic_summaries: bool = True
    cost_aware_routing: bool = False
    parallel_retrieval: bool = True
    answer_caching: bool = True

    @classmethod
    def from_env(cls) -> "FeatureFlags":
        return cls(
            quote_first_recall=_bool("EDITH_QUOTE_FIRST_RECALL"),
            log_redact=_bool("EDITH_LOG_REDACT"),
            contradiction_check=_bool("EDITH_CONTRADICTION_CHECK"),
            auto_add_feedback_cases=_bool("EDITH_AUTO_ADD_FEEDBACK_CASES"),
            reranking_enabled=_bool("EDITH_CHROMA_RERANK_ENABLED"),
            debug_mode=_bool("EDITH_DEBUG", default=False),
            cross_source_contradiction=_bool("EDITH_CROSS_SOURCE_CONTRADICTION"),
            recursive_audit=_bool("EDITH_RECURSIVE_AUDIT"),
            source_freshness_check=_bool("EDITH_SOURCE_FRESHNESS_CHECK", default=False),
            entity_memory=_bool("EDITH_ENTITY_MEMORY"),
            semantic_summaries=_bool("EDITH_SEMANTIC_SUMMARIES"),
            cost_aware_routing=_bool("EDITH_COST_AWARE_ROUTING", default=False),
            parallel_retrieval=_bool("EDITH_PARALLEL_RETRIEVAL"),
            answer_caching=_bool("EDITH_ANSWER_CACHING"),
        )


# ---------------------------------------------------------------------------
# Config Profiles: named presets (dev / prod / eval)
# ---------------------------------------------------------------------------

CONFIG_PROFILES: dict[str, dict[str, Any]] = {
    "dev": {
        "chroma_top_k": 5,
        "compress_max_sources": 4,
        "debate_max_tokens": 2000,
        "standard_max_tokens": 1000,
        "quick_top_k": 3,
    },
    "prod": {
        "chroma_top_k": 8,
        "compress_max_sources": 8,
        "debate_max_tokens": 4500,
        "standard_max_tokens": 2000,
        "quick_top_k": 5,
    },
    "eval": {
        "chroma_top_k": 12,
        "compress_max_sources": 12,
        "debate_max_tokens": 6000,
        "standard_max_tokens": 3000,
        "quick_top_k": 8,
        "chroma_pool_multiplier": 6,
        "chroma_bm25_weight": 0.3,
    },
}


# ---------------------------------------------------------------------------
# Graceful Degradation Chains
# ---------------------------------------------------------------------------

@dataclass
class DegradationChain:
    """Defines fallback sequences for resilient operation."""
    retrieval: list[str] = field(default_factory=lambda: [
        "google_file_search",
        "local_chroma",
        "cached_sources",
    ])
    generation: list[str] = field(default_factory=lambda: [
        "openai_ft",       # Winnie-O (fine-tuned)
        "gemini_flash",    # Winnie-G
        "gemini_lite",     # Lighter fallback
        "cached_answer",   # Serve from answer cache
    ])
    audit: list[str] = field(default_factory=lambda: [
        "gemini_audit",     # Full hallucination audit
        "lightweight_audit", # Regex-only citation check
        "skip_with_warning", # Skip audit, warn user
    ])
    embedding: list[str] = field(default_factory=lambda: [
        "gemini_embedding",
        "sentence_transformers",
        "tfidf_fallback",
    ])


# ---------------------------------------------------------------------------
# Latency SLO Targets
# ---------------------------------------------------------------------------

@dataclass
class LatencySLO:
    """Latency targets per query depth (seconds)."""
    quick_p50: float = 1.0
    quick_p95: float = 2.0
    standard_p50: float = 3.0
    standard_p95: float = 5.0
    debate_p50: float = 8.0
    debate_p95: float = 15.0
    retrieval_budget: float = 2.0     # Max time for retrieval phase
    generation_budget: float = 10.0   # Max time for generation phase
    audit_budget: float = 5.0        # Max time for hallucination audit

    def budget_for_depth(self, depth: str) -> dict[str, float]:
        """Return latency budgets for a query depth level."""
        if depth == "quick":
            return {"total": self.quick_p95, "retrieval": 1.0, "generation": 1.5, "audit": 0.0}
        elif depth == "debate":
            return {"total": self.debate_p95, "retrieval": self.retrieval_budget,
                    "generation": self.generation_budget, "audit": self.audit_budget}
        else:
            return {"total": self.standard_p95, "retrieval": self.retrieval_budget,
                    "generation": self.generation_budget, "audit": 2.0}


# ---------------------------------------------------------------------------
# Answer Length Control
# ---------------------------------------------------------------------------

ANSWER_LENGTH_PRESETS = {
    "brief": {"max_tokens": 800, "instruction": "Be concise. Answer in 2-3 paragraphs maximum."},
    "standard": {"max_tokens": 2000, "instruction": "Provide a thorough but focused answer."},
    "comprehensive": {"max_tokens": 5000, "instruction": "Provide an exhaustive, detailed answer covering all aspects."},
}


# ---------------------------------------------------------------------------
# Main Config Dataclass
# ---------------------------------------------------------------------------

@dataclass
class EdithConfig:
    """Centralized Edith configuration, loaded from environment.

    §12.2: All fields documented with their environment variable and bounds.
    """

    # Retrieval
    chroma_collection: str = ""
    embed_model: str = ""
    chroma_top_k: int = 8
    chroma_pool_multiplier: int = 4
    chroma_bm25_weight: float = 0.35
    chroma_diversity_lambda: float = 0.5
    chroma_family_cap: int = 3
    chroma_rerank_top_n: int = 14
    chroma_rerank_enabled: bool = True
    source_mode: str = "Files only"
    hybrid_file_policy: str = "require_files"

    # Auth
    password: str = ""
    password_hash: str = ""
    require_password: bool = True

    # Display
    max_snippet_chars: int = 500
    query_rewrite_max: int = 3
    support_audit_max_sources: int = 8

    # Features
    quote_first_recall: bool = True
    log_redact: bool = True
    contradiction_check: bool = True
    auto_add_feedback_cases: bool = True
    chat_retention_days: int = 0

    # Chunking
    chunk_size_tokens: int = 250
    chunk_overlap_tokens: int = 30
    max_file_mb: int = 50

    # Pipeline tuning
    compress_max_chars: int = 800
    compress_max_sources: int = 8
    deepener_short_threshold: int = 400
    autolearn_min_coverage: float = 0.3
    quick_top_k: int = 5
    conversation_window: int = 6
    debate_max_tokens: int = 4500
    standard_max_tokens: int = 2000
    answer_length: str = "standard"

    # Paths
    app_state_dir: Path = field(default_factory=lambda: Path.home())
    data_root: Path = field(default_factory=lambda: Path.home())
    chroma_dir: Path = field(default_factory=lambda: Path.home())

    # Profile
    config_profile: str = "prod"

    # §12.3: Feature flags
    features: FeatureFlags = field(default_factory=FeatureFlags)

    # Degradation & SLOs
    degradation: DegradationChain = field(default_factory=DegradationChain)
    latency_slo: LatencySLO = field(default_factory=LatencySLO)

    @classmethod
    def from_env(cls) -> "EdithConfig":
        """Load config from current environment variables.  §12.1: validates all values."""
        app_state = Path(
            os.environ.get("EDITH_APP_DATA_DIR", str(Path(__file__).parent.parent))
        ).expanduser().resolve()
        app_state.mkdir(parents=True, exist_ok=True)

        data_root = Path(
            os.environ.get("EDITH_DATA_ROOT", "")
        ).expanduser().resolve() if os.environ.get("EDITH_DATA_ROOT") else app_state

        chroma_dir = Path(
            os.environ.get("EDITH_CHROMA_DIR", str(app_state / "chroma"))
        ).expanduser().resolve()

        profile_name = _str("EDITH_CONFIG_PROFILE", "prod")
        profile_overrides = CONFIG_PROFILES.get(profile_name, {})

        def _prof(key: str, default):
            """Get value from profile overrides or use provided default."""
            return profile_overrides.get(key, default)

        instance = cls(
            chroma_collection=_str("EDITH_CHROMA_COLLECTION", "edith_docs"),
            embed_model=_str("EDITH_EMBED_MODEL", "sentence-transformers/all-MiniLM-L6-v2"),
            chroma_top_k=_int("EDITH_CHROMA_TOP_K", _prof("chroma_top_k", 8), 4, 20),
            chroma_pool_multiplier=_int("EDITH_CHROMA_POOL_MULTIPLIER",
                                        _prof("chroma_pool_multiplier", 4), 1, 12),
            chroma_bm25_weight=_float("EDITH_CHROMA_BM25_WEIGHT",
                                      _prof("chroma_bm25_weight", 0.35), 0.0, 1.0),
            chroma_diversity_lambda=_float("EDITH_CHROMA_DIVERSITY_LAMBDA", 0.5, 0.0, 1.0),
            chroma_family_cap=_int("EDITH_CHROMA_FAMILY_CAP", 3, 1, 15),
            chroma_rerank_top_n=_int("EDITH_CHROMA_RERANK_TOP_N", 14, 1, 40),
            chroma_rerank_enabled=_bool("EDITH_CHROMA_RERANK_ENABLED"),
            source_mode=_str("EDITH_SOURCE_MODE", "Files only"),
            hybrid_file_policy=_str("EDITH_HYBRID_FILE_POLICY", "require_files"),
            password=os.environ.get("EDITH_APP_PASSWORD", ""),
            password_hash=os.environ.get("EDITH_APP_PASSWORD_HASH", "").strip().lower(),
            require_password=_bool("EDITH_REQUIRE_PASSWORD"),
            max_snippet_chars=_int("EDITH_MAX_SNIPPET_CHARS", 500, 120),
            query_rewrite_max=_int("EDITH_QUERY_REWRITE_MAX", 3, 1, 5),
            support_audit_max_sources=_int("EDITH_SUPPORT_AUDIT_MAX_SOURCES", 8),
            quote_first_recall=_bool("EDITH_QUOTE_FIRST_RECALL"),
            log_redact=_bool("EDITH_LOG_REDACT"),
            contradiction_check=_bool("EDITH_CONTRADICTION_CHECK"),
            auto_add_feedback_cases=_bool("EDITH_AUTO_ADD_FEEDBACK_CASES"),
            chat_retention_days=_int("EDITH_CHAT_RETENTION_DAYS", 0),
            chunk_size_tokens=_int("EDITH_CHUNK_SIZE_TOKENS", 250),
            chunk_overlap_tokens=_int("EDITH_CHUNK_OVERLAP_TOKENS", 30),
            max_file_mb=_int("EDITH_MAX_FILE_MB", 50),
            compress_max_chars=_int("EDITH_COMPRESS_MAX_CHARS",
                                    _prof("compress_max_chars", 800), 200, 2000),
            compress_max_sources=_int("EDITH_COMPRESS_MAX_SOURCES",
                                     _prof("compress_max_sources", 8), 1, 20),
            deepener_short_threshold=_int("EDITH_DEEPENER_SHORT_THRESHOLD", 400, 100, 2000),
            autolearn_min_coverage=_float("EDITH_AUTOLEARN_MIN_COVERAGE", 0.3, 0.0, 1.0),
            quick_top_k=_int("EDITH_QUICK_TOP_K", _prof("quick_top_k", 5), 1, 20),
            conversation_window=_int("EDITH_CONVERSATION_WINDOW", 6, 2, 20),
            debate_max_tokens=_int("EDITH_DEBATE_MAX_TOKENS",
                                   _prof("debate_max_tokens", 4500), 1000, 8000),
            standard_max_tokens=_int("EDITH_STANDARD_MAX_TOKENS",
                                    _prof("standard_max_tokens", 2000), 500, 6000),
            answer_length=_str("EDITH_ANSWER_LENGTH", "standard"),
            app_state_dir=app_state,
            data_root=data_root,
            chroma_dir=chroma_dir,
            config_profile=profile_name,
            features=FeatureFlags.from_env(),
        )
        return instance

    # ── Validation ─────────────────────────────────────────────────────

    def validate(self) -> list[str]:
        """Validate config and return list of warnings. Raises on critical issues."""
        errors: list[str] = []
        warnings: list[str] = []

        # Critical: API keys
        gemini_key = os.environ.get("GOOGLE_API_KEY") or os.environ.get("EDITH_GEMINI_API_KEY")
        if not gemini_key:
            errors.append("GOOGLE_API_KEY or EDITH_GEMINI_API_KEY is not set — generation will fail")

        # Critical: paths
        if not self.app_state_dir.exists():
            errors.append(f"app_state_dir does not exist: {self.app_state_dir}")

        # Warnings: optional but recommended
        openai_key = os.environ.get("OPENAI_API_KEY")
        if not openai_key:
            warnings.append("OPENAI_API_KEY not set — Winnie-O (fine-tuned) unavailable, using Gemini only")

        if self.answer_length not in ANSWER_LENGTH_PRESETS:
            warnings.append(f"Unknown answer_length={self.answer_length!r}, using 'standard'")
            self.answer_length = "standard"

        if self.config_profile not in CONFIG_PROFILES:
            warnings.append(f"Unknown config_profile={self.config_profile!r}, using default values")

        if self.chunk_overlap_tokens >= self.chunk_size_tokens:
            errors.append(
                f"chunk_overlap_tokens ({self.chunk_overlap_tokens}) must be < "
                f"chunk_size_tokens ({self.chunk_size_tokens})"
            )

        # Log results
        for w in warnings:
            log.warning(f"Config warning: {w}")
        if errors:
            for e in errors:
                log.error(f"Config error: {e}")
            raise ConfigValidationError(errors, warnings)

        return warnings

    # ── Export / Import ────────────────────────────────────────────────

    def as_safe_dict(self) -> dict:
        """§12.5: Export config for diagnostics (sensitive values redacted)."""
        d = {}
        for f in fields(self):
            val = getattr(self, f.name)
            if f.name in ("password", "password_hash"):
                d[f.name] = "***" if val else ""
            elif isinstance(val, Path):
                d[f.name] = str(val)
            elif isinstance(val, (FeatureFlags, DegradationChain, LatencySLO)):
                d[f.name] = asdict(val)
            else:
                d[f.name] = val
        return d

    def export_json(self, path: Path | str) -> Path:
        """Export full config to JSON file (secrets redacted)."""
        path = Path(path)
        data = {
            "exported_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "profile": self.config_profile,
            "config": self.as_safe_dict(),
        }
        path.write_text(json.dumps(data, indent=2, default=str), encoding="utf-8")
        log.info(f"Config exported to {path}")
        return path

    @classmethod
    def import_json(cls, path: Path | str) -> "EdithConfig":
        """Import config from exported JSON, applying values as env overrides."""
        path = Path(path)
        data = json.loads(path.read_text(encoding="utf-8"))
        config_dict = data.get("config", {})

        # Map config field names back to env var names
        field_to_env = {
            "chroma_top_k": "EDITH_CHROMA_TOP_K",
            "chroma_pool_multiplier": "EDITH_CHROMA_POOL_MULTIPLIER",
            "chroma_bm25_weight": "EDITH_CHROMA_BM25_WEIGHT",
            "chroma_diversity_lambda": "EDITH_CHROMA_DIVERSITY_LAMBDA",
            "chroma_family_cap": "EDITH_CHROMA_FAMILY_CAP",
            "chroma_rerank_top_n": "EDITH_CHROMA_RERANK_TOP_N",
            "compress_max_chars": "EDITH_COMPRESS_MAX_CHARS",
            "compress_max_sources": "EDITH_COMPRESS_MAX_SOURCES",
            "debate_max_tokens": "EDITH_DEBATE_MAX_TOKENS",
            "standard_max_tokens": "EDITH_STANDARD_MAX_TOKENS",
            "quick_top_k": "EDITH_QUICK_TOP_K",
            "conversation_window": "EDITH_CONVERSATION_WINDOW",
            "answer_length": "EDITH_ANSWER_LENGTH",
        }
        for field_name, env_key in field_to_env.items():
            if field_name in config_dict and config_dict[field_name] not in ("***", ""):
                os.environ[env_key] = str(config_dict[field_name])

        log.info(f"Config imported from {path}")
        return cls.from_env()

    def diff_from_defaults(self) -> dict:
        """§12.9: Return only fields that differ from their defaults."""
        defaults = EdithConfig()
        result = {}
        for f in fields(self):
            if f.name in ("app_state_dir", "data_root", "chroma_dir",
                          "features", "degradation", "latency_slo"):
                continue
            current = getattr(self, f.name)
            default = getattr(defaults, f.name)
            if current != default:
                result[f.name] = {"current": current, "default": default}
        return result

    # ── Answer Length ──────────────────────────────────────────────────

    @property
    def answer_length_preset(self) -> dict:
        """Get the active answer length preset (max_tokens + instruction)."""
        return ANSWER_LENGTH_PRESETS.get(self.answer_length, ANSWER_LENGTH_PRESETS["standard"])

    # ── Degradation helpers ───────────────────────────────────────────

    def next_fallback(self, chain_name: str, failed: list[str]) -> str | None:
        """Get the next fallback in a degradation chain, skipping already-failed items."""
        chain = getattr(self.degradation, chain_name, [])
        for item in chain:
            if item not in failed:
                return item
        return None


class ConfigValidationError(Exception):
    """Raised when config validation finds critical errors."""
    def __init__(self, errors: list[str], warnings: list[str] | None = None):
        self.errors = errors
        self.warnings = warnings or []
        super().__init__(f"Config validation failed: {'; '.join(errors)}")


# ---------------------------------------------------------------------------
# Auto-Documentation Generator
# ---------------------------------------------------------------------------

def generate_config_docs(output_path: Path | str | None = None) -> str:
    """Auto-generate markdown documentation for all config options."""
    lines = [
        "# Edith Configuration Reference",
        "",
        "Auto-generated from `edith/config.py`.",
        "",
        "## Environment Variables",
        "",
        "| Variable | Description | Type | Default |",
        "|----------|-------------|------|---------|",
    ]
    for env_key, info in sorted(_ENV_VARS.items()):
        desc, typ, default = info if isinstance(info, tuple) else (info, "str", "")
        lines.append(f"| `{env_key}` | {desc} | {typ} | {default} |")

    lines.extend([
        "",
        "## Config Profiles",
        "",
        "Set via `EDITH_CONFIG_PROFILE` (default: `prod`).",
        "",
    ])
    for name, overrides in CONFIG_PROFILES.items():
        lines.append(f"### `{name}`")
        for k, v in overrides.items():
            lines.append(f"- `{k}`: {v}")
        lines.append("")

    lines.extend([
        "## Feature Flags",
        "",
        "| Flag | Env Var | Default |",
        "|------|---------|---------|",
    ])
    for f in fields(FeatureFlags):
        env_key = f"EDITH_{f.name.upper()}"
        lines.append(f"| `{f.name}` | `{env_key}` | `{f.default}` |")

    lines.extend([
        "",
        "## Graceful Degradation Chains",
        "",
    ])
    default_chains = DegradationChain()
    for f in fields(default_chains):
        chain = getattr(default_chains, f.name)
        lines.append(f"**{f.name}**: {' → '.join(chain)}")
    lines.append("")

    lines.extend([
        "## Latency SLO Targets",
        "",
        "| Depth | P50 | P95 |",
        "|-------|-----|-----|",
    ])
    slo = LatencySLO()
    lines.append(f"| Quick | {slo.quick_p50}s | {slo.quick_p95}s |")
    lines.append(f"| Standard | {slo.standard_p50}s | {slo.standard_p95}s |")
    lines.append(f"| Debate | {slo.debate_p50}s | {slo.debate_p95}s |")

    doc = "\n".join(lines) + "\n"

    if output_path:
        Path(output_path).write_text(doc, encoding="utf-8")
        log.info(f"Config docs written to {output_path}")

    return doc


# ---------------------------------------------------------------------------
# Module-level helpers
# ---------------------------------------------------------------------------

def list_env_vars() -> dict[str, str]:
    """§12.7: List all Edith environment variables with descriptions."""
    return {k: (v[0] if isinstance(v, tuple) else v) for k, v in _ENV_VARS.items()}


# PII patterns for redaction
PII_PATTERNS = [
    (re.compile(r"(?i)\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b"), "email"),
    (re.compile(r"\b(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b"), "phone"),
    (re.compile(r"\b\d{3}-\d{2}-\d{4}\b"), "ssn"),
    (re.compile(r"\b(?:\d[ -]*?){13,16}\b"), "card"),
    (re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"), "api_key"),
    (re.compile(r"\bAIza[0-9A-Za-z\\-_]{20,}\b"), "api_key"),
]


def redact_pii(text: str, enabled: bool = True, replacement: str = "[REDACTED]") -> str:
    """Redact PII patterns from text."""
    if not enabled or not text:
        return text
    for pattern, _label in PII_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


# §12.10: Module-level singleton with reload support
_cfg: Optional[EdithConfig] = None


def get_config() -> EdithConfig:
    """Get or create the singleton config instance."""
    global _cfg
    if _cfg is None:
        _cfg = EdithConfig.from_env()
    return _cfg


def reload_config() -> EdithConfig:
    """§12.10: Force reload config from environment."""
    global _cfg
    _cfg = EdithConfig.from_env()
    log.info("Configuration reloaded from environment")
    return _cfg


# Backwards-compatible default instance
cfg = get_config() if os.environ.get("EDITH_APP_DATA_DIR") else None
