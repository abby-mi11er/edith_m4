#!/usr/bin/env python3
"""
E.D.I.T.H. Full Wiring Trial
=================================
Tests EVERY module, route file, connector, stream, event, panel,
component, hook, pipeline, and script listed in MODULE_WIRING_MAP.md.

Run:
    source .venv/bin/activate
    python tests/full_wiring_trial.py
"""
from __future__ import annotations
import importlib, os, sys, json
from pathlib import Path

os.chdir(Path(__file__).parent.parent)
sys.path.insert(0, ".")

from dotenv import load_dotenv
load_dotenv(override=True)

passed = failed = 0
errors: list[str] = []

def ok(msg):
    global passed; passed += 1; print(f"  ✅ {msg}")
def fail(msg, detail=""):
    global failed; failed += 1
    full = f"  ❌ {msg}" + (f" — {detail}" if detail else "")
    errors.append(full); print(full)

def can_import(mod, label=""):
    try:
        importlib.import_module(mod)
        ok(label or mod)
        return True
    except Exception as e:
        fail(label or mod, str(e)[:80])
        return False

def file_exists(path, label=""):
    p = Path(path)
    if p.exists():
        ok(label or str(p))
        return True
    else:
        fail(label or str(p), "file not found")
        return False

def has_attr(mod_name, attr_name, label=""):
    try:
        mod = importlib.import_module(mod_name)
        if hasattr(mod, attr_name):
            ok(label or f"{mod_name}.{attr_name}")
        else:
            fail(label or f"{mod_name}.{attr_name}", "attribute not found")
    except Exception as e:
        fail(label or f"{mod_name}.{attr_name}", str(e)[:60])

# ═══════════════════════════════════════════════════════════════
print("═" * 60)
print("  E.D.I.T.H. FULL WIRING TRIAL")
print("  Tests every module in MODULE_WIRING_MAP.md")
print("═" * 60)

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 1: AI / RAG Engine (12 modules)")
print(f"{'━'*60}")
for m in [
    "backend_logic", "chroma_backend", "chroma_tuning", "completions",
    "retrieval_enhancements", "retrieval_improvements", "citation_formatter",
    "google_retrieval", "hybrid_engine", "mlx_embeddings", "mlx_inference",
    "vector_mapping",
]:
    can_import(f"server.{m}", f"AI/RAG: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 2: Causal Engine (7 modules)")
print(f"{'━'*60}")
for m in [
    "causal_engine", "causal_discovery", "causal_raytracing",
    "simulation_deck", "grounded_guardrails", "connectome",
    "shadow_discovery",
]:
    can_import(f"server.{m}", f"Causal: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 3: Cognitive Engine (5 modules)")
print(f"{'━'*60}")
for m in [
    "cognitive_engine", "socratic_navigator", "socratic_coach",
    "pedagogy", "index_pedagogy",
]:
    can_import(f"server.{m}", f"Cognitive: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 4: Research & Discovery (7 modules)")
print(f"{'━'*60}")
for m in [
    "openalex", "scholarly_repositories", "lit_locator",
    "research_workflows", "discovery_mode", "deep_dive", "peer_review",
]:
    can_import(f"server.{m}", f"Research: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 5: Forensic / Method Lab (5 modules)")
print(f"{'━'*60}")
for m in [
    "forensic_audit", "paper_deconstructor", "method_lab",
    "method_sandbox", "semantic_drift",
]:
    can_import(f"server.{m}", f"Forensic: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 6: Sniper Audit (1 module)")
print(f"{'━'*60}")
can_import("server.sniper_audit", "Sniper: sniper_audit")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 7: Intelligence Suite (8 modules)")
print(f"{'━'*60}")
for m in [
    "dream_engine", "semantic_drift", "shadow_drafter",
    "speculative_indexer", "spatial_audio", "analytics",
    "monitoring", "operational_rhythm",
]:
    can_import(f"server.{m}", f"Intel: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 8: Security Layer (8 modules)")
print(f"{'━'*60}")
for m in [
    "security", "security_hardening", "security_enhancements",
    "security_features", "security_improvements", "anomaly",
    "rbac", "trust_center",
]:
    can_import(f"server.{m}", f"Security: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 9: Orchestration (6 modules)")
print(f"{'━'*60}")
for m in [
    "auto_maintenance", "committee", "vibe_coder",
    "pipeline_utils", "auto_annotator", "prefetcher",
]:
    can_import(f"server.{m}", f"Orchestration: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 10: Citadel (5 modules)")
print(f"{'━'*60}")
for m in [
    "citadel_boot", "citadel_bridge", "citadel_connectome_master",
    "citadel_neural_net", "citadel_theme",
]:
    can_import(f"server.{m}", f"Citadel: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 11: Training & Fine-tuning (4 modules)")
print(f"{'━'*60}")
for m in [
    "training_tools", "training_enhancements", "training_devops", "lora_trainer",
]:
    can_import(f"server.{m}", f"Training: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 12: Model Management (4 modules)")
print(f"{'━'*60}")
for m in [
    "model_registry", "model_improvements", "model_utils", "prompts",
]:
    can_import(f"server.{m}", f"Models: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 13: External Connectors — Legacy (4 modules)")
print(f"{'━'*60}")
for m in [
    "notion_bridge", "connectors_full", "desktop_features", "wasm_sovereignty",
]:
    can_import(f"server.{m}", f"Legacy: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 14: 15 Connector Bridges")
print(f"{'━'*60}")
bridges = [
    ("zotero_bridge", "Zotero"),
    ("connected_papers_bridge", "Connected Papers"),
    ("anthropic_bridge", "Claude/Anthropic"),
    ("perplexity_bridge", "Perplexity Sonar"),
    ("consensus_bridge", "Consensus"),
    ("dagitty_bridge", "DAGitty/R"),
    ("overleaf_bridge", "Overleaf"),
    ("mathpix_bridge", "MathPix OCR"),
    ("legiscan_bridge", "LegiScan"),
    ("stata_bridge", "Stata"),
    ("google_earth_bridge", "Google Earth Engine"),
    ("mendeley_bridge", "Mendeley"),
    ("nyt_bridge", "NYT"),
    ("openalex", "OpenAlex"),
    ("notion_bridge", "Notion"),
]
for mod, label in bridges:
    can_import(f"server.{mod}", f"Connector: {label}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 15: Infrastructure & System (14 modules)")
print(f"{'━'*60}")
for m in [
    "infrastructure", "server_infra", "storage_manager",
    "drive_initialization", "session_lock", "session_memory",
    "errors", "utils", "logging_config", "tls_config",
    "input_sanitizer", "prompt_guard", "rate_limiter", "vault_config",
]:
    can_import(f"server.{m}", f"Infra: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 16: Miscellaneous (18 modules)")
print(f"{'━'*60}")
for m in [
    "bolt_journal", "synapse_bridge", "event_bus", "config",
    "subconscious_streams", "mission_runner", "mission_templates",
    "shared_mode", "neural_health_hud", "metabolic_monitor",
    "hw_monitor", "antigravity_engine", "oracle_engine",
    "jarvis_layer", "memory_enhancements", "memory_improvements",
    "memory_pinning", "memory_scaler", "reasoning_enhancements",
    "ui_enhancements", "api_improvements", "export_academic",
    "export_notes", "biometric_vault", "knowledge_graph",
    "graph_vector_engine", "indexing_enhancements",
]:
    can_import(f"server.{m}", f"Misc: {m}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 17: All 33 Route Files")
print(f"{'━'*60}")
route_files = [
    "HANDLER_MAP", "antigravity", "brain", "causal", "chat",
    "citadel_api", "cockpit", "cognitive", "connectors_hub",
    "doctor", "event_bus", "export", "ferrari", "indexing",
    "integrations", "intelligence", "jarvis", "library",
    "missions", "models", "notes", "openalex", "orchestration",
    "pipelines", "reasoning", "research", "search", "security",
    "sniper", "streams", "system", "training", "vault",
]
for r in route_files:
    can_import(f"server.routes.{r}", f"Route: {r}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 18: Route Router Objects")
print(f"{'━'*60}")
# Key route files should export a router
for r in ["citadel_api", "cockpit", "connectors_hub", "event_bus",
           "ferrari", "missions", "sniper", "streams", "vault",
           "chat", "brain", "causal", "cognitive", "doctor",
           "export", "indexing", "intelligence", "jarvis",
           "library", "notes", "openalex", "orchestration",
           "pipelines", "reasoning", "research", "search",
           "security", "system", "training"]:
    has_attr(f"server.routes.{r}", "router", f"Router: {r}.router")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 19: 13 Pipelines")
print(f"{'━'*60}")
pipelines = [
    "build_graph", "connectors", "dual_brain", "eval_improvements",
    "extract_entities", "feedback_trainer", "ingest_papers",
    "integration_improvements", "phd_os_improvements",
    "pipeline_improvements", "run_eval", "training_improvements", "utils",
]
for p in pipelines:
    can_import(f"pipelines.{p}", f"Pipeline: {p}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 20: Key Scripts")
print(f"{'━'*60}")
scripts = [
    "mount_watcher.py", "overnight_sharpen.py", "chroma_index.py",
    "train_winnie.py", "build_master_training.py", "cost_tracker.py",
    "eval_rag.py", "eval_benchmark.py", "eval_regression.py",
    "corpus_snapshot.py", "fine_tune_sft.py", "security_checks.py",
    "desktop_launcher.py", "build_phd_os_indexes.py",
    "graph_analytics.py", "index_health_report.py",
    "clean_training_data.py", "dedup_training.py",
    "generate_training_data.py", "generate_rag_pairs.py",
    "generate_ontology_training_data.py",
    "seed_citadel_graph.py", "annotate_daily.py",
    "convert_anki_csv.py", "cli.py", "doctor.py",
]
for s in scripts:
    file_exists(f"scripts/{s}", f"Script: {s}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 21: 30 Frontend Panels")
print(f"{'━'*60}")
panels = [
    "ChatPanel.tsx", "LibraryPanel.tsx", "NotesPanel.tsx",
    "SettingsPanel.tsx", "ForensicWorkbenchPanel.tsx",
    "CausalLabPanel.tsx", "GraphPanel.tsx", "MapPanel.tsx",
    "OpenAlexPanel.tsx", "SocraticChamberPanel.tsx",
    "CognitivePanel.tsx", "NeuralHudPanel.tsx", "DoctorPanel.tsx",
    "TrustCenterPanel.tsx", "RunsPanel.tsx", "OraclePanel.tsx",
    "RhythmPanel.tsx", "DevOpsPanel.tsx", "DatasetsPanel.tsx",
    "InspectorPanel.tsx", "ToolsPanel.tsx", "MissionMapPanel.tsx",
    "CommandPalette.tsx", "DocumentViewer.tsx", "WelcomePage.tsx",
    "SetupWizard.tsx", "ErrorBoundary.tsx", "IndexingBanner.tsx",
    "ThreadSidebar.tsx", "ToastProvider.tsx",
]
for p in panels:
    file_exists(f"renderer/src/panels/{p}", f"Panel: {p}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 22: 15 Frontend Components")
print(f"{'━'*60}")
components = [
    "ActionComponents.tsx", "CockpitView.tsx", "CommandPalette.tsx",
    "EmptyState.tsx", "ExplanatoryModes.tsx", "GlobalComposer.tsx",
    "LaunchReadiness.tsx", "LoadingSkeleton.tsx", "ModeSwitcher.tsx",
    "NavRail.tsx", "OnboardingWizard.tsx", "ResilienceUI.tsx",
    "SoulGauge.tsx", "StateWelding.tsx", "StressTest.tsx",
]
for c in components:
    file_exists(f"renderer/src/components/{c}", f"Component: {c}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 23: 12 Frontend Hooks")
print(f"{'━'*60}")
hooks = [
    "useActiveTabPurge.ts", "useApiAction.ts", "useDebounce.ts",
    "useGestureEngine.ts", "useHardwareProfile.ts",
    "useKeyboardShortcuts.ts", "useMediaQuery.ts",
    "usePanelImprovements.ts", "useScrollRestoration.ts",
    "useSpringPhysics.ts", "useTheme.ts", "useTouchGestures.ts",
]
for h in hooks:
    file_exists(f"renderer/src/hooks/{h}", f"Hook: {h}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 24: EventBus — 13+ Subscribers")
print(f"{'━'*60}")
try:
    from server.event_bus import EventBus
    bus = EventBus()
    ok(f"EventBus instantiates")
    if hasattr(bus, 'subscribers') or hasattr(bus, '_subscribers') or hasattr(bus, 'subscribe'):
        ok("EventBus has subscribe mechanism")
    if hasattr(bus, 'emit') or hasattr(bus, 'publish'):
        ok("EventBus has emit/publish")
    if hasattr(bus, 'catalog') or hasattr(bus, 'get_catalog'):
        ok("EventBus has catalog")
except Exception as e:
    fail(f"EventBus", str(e)[:80])

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 25: Subconscious Streams")
print(f"{'━'*60}")
try:
    mod = importlib.import_module("server.subconscious_streams")
    streams = ["SubconsciousMemory", "MetabolicBalancer", "SocraticPeerReview",
                "SpeculativeHorizon", "SovereignAudit"]
    for s in streams:
        if hasattr(mod, s):
            ok(f"Stream: {s}")
        else:
            fail(f"Stream: {s}", "class not found")
except Exception as e:
    fail("subconscious_streams", str(e)[:80])

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 26: Mission Templates")
print(f"{'━'*60}")
try:
    mod = importlib.import_module("server.mission_templates")
    templates = ["lit_review", "audit_paper", "class_prep", "policy_impact"]
    if hasattr(mod, "MISSION_TEMPLATES"):
        tpl_data = str(mod.MISSION_TEMPLATES)
        for t in templates:
            if t in tpl_data:
                ok(f"Mission: {t}")
            else:
                fail(f"Mission: {t}")
    else:
        for t in templates:
            if any(t in str(getattr(mod, a, "")) for a in dir(mod)):
                ok(f"Mission: {t} (referenced)")
            else:
                fail(f"Mission: {t}")
except Exception as e:
    fail("mission_templates", str(e)[:80])

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 27: Key Function Exports")
print(f"{'━'*60}")
key_exports = [
    ("server.completions", "speculative_generate", "Completions: speculative_generate"),
    ("server.backend_logic", "generate_text_via_chain", "Backend: generate_text_via_chain"),
    ("server.drive_initialization", "initialize_soul_drive", "DriveInit: initialize_soul_drive"),
    ("server.drive_initialization", "verify_soul_drive", "DriveInit: verify_soul_drive"),
    ("server.drive_initialization", "find_bolt", "DriveInit: find_bolt"),
    ("server.biometric_vault", "BiometricVault", "BiometricVault class"),
    ("server.event_bus", "EventBus", "EventBus class"),
    ("server.config", "CHROMA_DIR", "Config: CHROMA_DIR"),
    ("server.config", "API_KEY", "Config: API_KEY"),
    ("server.vault_config", "VAULT_ROOT", "VaultConfig: VAULT_ROOT"),
    ("server.vault_config", "CORPUS_DIR", "VaultConfig: CORPUS_DIR"),
    ("server.vault_config", "TRAINING_DIR", "VaultConfig: TRAINING_DIR"),
    ("server.citadel_boot", "enforce_storage_sovereignty", "CitadelBoot: enforce_storage_sovereignty"),
    ("server.causal_engine", "CausalPlayground", "CausalEngine: CausalPlayground"),
    ("server.cognitive_engine", "SocraticEngine", "CognitiveEngine: SocraticEngine"),
    ("server.sniper_audit", "full_sniper_audit", "SniperAudit: full_sniper_audit"),
    ("server.mission_runner", "MissionRunner", "MissionRunner class"),
    ("server.oracle_engine", "HeartbeatMonitor", "OracleEngine: HeartbeatMonitor"),
    ("server.neural_health_hud", "NeuralHealthHUD", "NeuralHealthHUD class"),
    ("server.operational_rhythm", "OperationalRhythm", "OperationalRhythm class"),
]
for mod_name, attr, label in key_exports:
    has_attr(mod_name, attr, label)

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 28: FastAPI App — Route Count")
print(f"{'━'*60}")
try:
    from server.main import app
    routes = [r for r in app.routes if hasattr(r, 'methods')]
    if len(routes) >= 350:
        ok(f"FastAPI: {len(routes)} routes registered (target: 350+)")
    else:
        fail(f"FastAPI: only {len(routes)} routes (target: 350+)")
except Exception as e:
    fail("FastAPI app", str(e)[:80])

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 29: .env → Bolt Paths")
print(f"{'━'*60}")
data_root = os.environ.get("EDITH_DATA_ROOT", "")
chroma_dir = os.environ.get("EDITH_CHROMA_DIR", "")
if "Edith Bolt" in data_root: ok(f"EDITH_DATA_ROOT → Bolt")
else: fail(f"EDITH_DATA_ROOT → {data_root}")
if "Edith Bolt" in chroma_dir: ok(f"EDITH_CHROMA_DIR → Bolt")
else: fail(f"EDITH_CHROMA_DIR → {chroma_dir}")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 30: Bolt Data Verification")
print(f"{'━'*60}")
bolt = Path(os.environ.get("EDITH_DATA_ROOT", "."))
bolt_checks = [
    ".edith_anchor", "ChromaDB", "ChromaDB/chroma.sqlite3",
    "Library", "Library/Research", "Library/Courses",
    "Brain", "Brain/edith_master_train.jsonl",
    "Stata_Work", "Stata_Work/Raw_Data",
    "Connectome", "Connectome/Snapshots",
    "Vault", "Vault/Corpus", "Vault/Forge",
    ".vault", "exports", "backups",
    "Memory", "Scratch", "Weights", "Sovereign_Proofs",
]
for sub in bolt_checks:
    p = bolt / sub
    if p.exists():
        ok(f"Bolt: {sub}")
    else:
        fail(f"Bolt: {sub} — MISSING")

# ───────────────────────────────────────────
print(f"\n{'━'*60}")
print(f"  Phase 31: Documentation Files")
print(f"{'━'*60}")
docs = [
    "docs/SOVEREIGN_ARCHITECTURE.md", "docs/ARCHITECTURE.md",
    "docs/MODULE_WIRING_MAP.md", "docs/WHAT_EDITH_CAN_DO.md",
    "docs/PRIVACY.md",
]
for d in docs:
    file_exists(d, f"Doc: {Path(d).name}")

# ═══════════════════════════════════════════════════════════════
total = passed + failed
print(f"\n{'═'*60}")
print(f"  E.D.I.T.H. FULL WIRING TRIAL COMPLETE")
print(f"{'═'*60}")
print(f"  Passed: {passed}  ✅")
print(f"  Failed: {failed}  ❌")
if total > 0:
    print(f"  Rate:   {passed/total*100:.1f}%")
print()
print(f"  Coverage:")
print(f"    Server modules:  Phase 1-16")
print(f"    Route files:     Phase 17-18 (33 files, routers)")
print(f"    Pipelines:       Phase 19 (13)")
print(f"    Scripts:         Phase 20 (26)")
print(f"    Panels:          Phase 21 (30)")
print(f"    Components:      Phase 22 (15)")
print(f"    Hooks:           Phase 23 (12)")
print(f"    EventBus:        Phase 24")
print(f"    Streams:         Phase 25 (5)")
print(f"    Missions:        Phase 26 (4)")
print(f"    Key exports:     Phase 27 (20)")
print(f"    FastAPI routes:  Phase 28")
print(f"    Env + Bolt:      Phase 29-30")
print(f"    Docs:            Phase 31")

if errors:
    print(f"\n  Failures:")
    for e in errors:
        print(f"  {e}")

sys.exit(0 if failed == 0 else 1)
